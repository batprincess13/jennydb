import { createHash, randomUUID } from "node:crypto";
import { createServer } from "node:http";

const port = Number(process.env.PORT || 3000);
const allowedOrigin = process.env.ALLOWED_ORIGIN || "https://jennydb.shopandhire.net";
const successUrl =
  process.env.SUCCESS_URL ||
  "https://jennydb.shopandhire.net/work-with-me/thank-you/";
const resendApiKey = process.env.RESEND_API_KEY?.trim();
const recipient = process.env.CONTACT_TO_EMAIL?.trim();
const sender =
  process.env.RESEND_FROM_EMAIL?.trim() ||
  "Jenny Website <website@shopandhire.net>";

const maxBodyBytes = 32_768;
const rateWindowMs = 10 * 60 * 1000;
const rateLimit = 5;
const rateBuckets = new Map();

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function clean(value, maxLength) {
  return typeof value === "string"
    ? value.replaceAll("\0", "").trim().slice(0, maxLength)
    : "";
}

function requestOrigin(request) {
  return clean(request.headers.origin, 300);
}

function corsHeaders(origin) {
  const headers = {
    "Access-Control-Allow-Headers": "Content-Type, Accept",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Cache-Control": "no-store",
    "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
    "Referrer-Policy": "no-referrer",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
  };
  if (origin === allowedOrigin) {
    headers["Access-Control-Allow-Origin"] = allowedOrigin;
    headers.Vary = "Origin";
  }
  return headers;
}

function sendJson(response, status, payload, origin) {
  response.writeHead(status, {
    ...corsHeaders(origin),
    "Content-Type": "application/json; charset=utf-8",
  });
  response.end(JSON.stringify(payload));
}

function sendHtml(response, status, title, message, origin) {
  const safeTitle = title.replace(/[<>&"']/g, "");
  const safeMessage = message.replace(/[<>&"']/g, "");
  response.writeHead(status, {
    ...corsHeaders(origin),
    "Content-Type": "text/html; charset=utf-8",
  });
  response.end(
    `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${safeTitle}</title><body><main><h1>${safeTitle}</h1><p>${safeMessage}</p><p><a href="https://jennydb.shopandhire.net/#contact">Return to the contact form</a></p></main></body></html>`,
  );
}

async function readBody(request) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > maxBodyBytes) {
      throw new HttpError(413, "The message is too large.");
    }
    chunks.push(chunk);
  }

  const raw = Buffer.concat(chunks).toString("utf8");
  const contentType = clean(request.headers["content-type"], 200);

  if (contentType.startsWith("application/json")) {
    try {
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        throw new Error("Invalid payload");
      }
      return parsed;
    } catch {
      throw new HttpError(400, "The form data could not be read.");
    }
  }

  if (contentType.startsWith("application/x-www-form-urlencoded")) {
    return Object.fromEntries(new URLSearchParams(raw));
  }

  throw new HttpError(415, "This form submission format is not supported.");
}

function clientAddress(request) {
  const forwarded = clean(request.headers["x-forwarded-for"], 300);
  return forwarded.split(",")[0]?.trim() || request.socket.remoteAddress || "unknown";
}

function enforceRateLimit(request) {
  const now = Date.now();
  const key = clientAddress(request);
  const bucket = rateBuckets.get(key);

  if (!bucket || now >= bucket.resetAt) {
    rateBuckets.set(key, { count: 1, resetAt: now + rateWindowMs });
    return;
  }

  if (bucket.count >= rateLimit) {
    throw new HttpError(
      429,
      "Too many messages were submitted. Please wait a few minutes and try again.",
    );
  }

  bucket.count += 1;

  if (rateBuckets.size > 5_000) {
    for (const [address, entry] of rateBuckets) {
      if (now >= entry.resetAt) rateBuckets.delete(address);
    }
  }
}

function validateSubmission(input) {
  const formType = clean(input.formType, 20);
  const name = clean(input.name, 80);
  const email = clean(input.email, 254);
  const business = clean(input.business, 120);
  const inquiryType = clean(input.inquiryType, 80);
  const message = clean(input.message, 5_000);
  const preferredDate = clean(input.preferredDate, 30);
  const preferredTime = clean(input.preferredTime, 30);
  const timezone = clean(input.timezone, 100);
  const context = clean(input.context, 5_000);
  const honey = clean(input._honey, 200);

  if (honey) return { spam: true };
  if (!["inquiry", "call"].includes(formType)) {
    throw new HttpError(400, "The form type is invalid.");
  }
  if (!name) throw new HttpError(400, "Please enter your name.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new HttpError(400, "Please enter a valid email address.");
  }

  if (formType === "inquiry" && !message) {
    throw new HttpError(400, "Please enter your message.");
  }

  if (
    formType === "call" &&
    (!preferredDate || !preferredTime || !timezone || !context)
  ) {
    throw new HttpError(
      400,
      "Please complete the preferred date, time, time zone, and discussion details.",
    );
  }

  return {
    spam: false,
    formType,
    name,
    email,
    business,
    inquiryType,
    message,
    preferredDate,
    preferredTime,
    timezone,
    context,
  };
}

function emailContent(submission) {
  const lines = [
    submission.formType === "call"
      ? "NEW WEBSITE CALL REQUEST"
      : "NEW WEBSITE INQUIRY",
    "",
    `Name: ${submission.name}`,
    `Email: ${submission.email}`,
    submission.business ? `Company: ${submission.business}` : "",
    submission.inquiryType
      ? `Nature of inquiry: ${submission.inquiryType}`
      : "",
    submission.formType === "call"
      ? `Preferred date: ${submission.preferredDate}`
      : "",
    submission.formType === "call"
      ? `Preferred time: ${submission.preferredTime}`
      : "",
    submission.formType === "call"
      ? `Time zone: ${submission.timezone}`
      : "",
    "",
    submission.formType === "call"
      ? "What they would like to discuss:"
      : "Message:",
    submission.formType === "call"
      ? submission.context
      : submission.message,
    "",
    "Source: jennydb.shopandhire.net",
  ];
  return lines.filter((line) => line !== "").join("\n");
}

async function deliverEmail(submission) {
  if (!resendApiKey || !recipient) {
    throw new HttpError(503, "Email delivery is temporarily unavailable.");
  }

  const minuteBucket = Math.floor(Date.now() / 60_000);
  const idempotencyKey = createHash("sha256")
    .update(
      JSON.stringify({
        minuteBucket,
        formType: submission.formType,
        email: submission.email,
        content: emailContent(submission),
      }),
    )
    .digest("hex");

  const subject =
    submission.formType === "call"
      ? `Website call request | ${submission.name}`
      : `Website inquiry | ${submission.name}`;

  const resendResponse = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${resendApiKey}`,
      "Content-Type": "application/json",
      "Idempotency-Key": `jenny-form-${idempotencyKey}`,
    },
    body: JSON.stringify({
      from: sender,
      to: [recipient],
      reply_to: submission.email,
      subject,
      text: emailContent(submission),
    }),
  });

  if (!resendResponse.ok) {
    console.error("Resend delivery failed", { status: resendResponse.status });
    throw new HttpError(
      502,
      "Your message could not be delivered. Please try again in a few minutes.",
    );
  }

  const result = await resendResponse.json();
  return clean(result.id, 200) || randomUUID();
}

function wantsJson(request) {
  return clean(request.headers.accept, 300).includes("application/json");
}

const server = createServer(async (request, response) => {
  const origin = requestOrigin(request);

  try {
    const url = new URL(request.url || "/", "http://localhost");

    if (request.method === "GET" && url.pathname === "/health") {
      return sendJson(
        response,
        200,
        {
          ok: true,
          service: "jenny-website-forms",
          emailConfigured: Boolean(resendApiKey && recipient),
        },
        origin,
      );
    }

    if (request.method === "OPTIONS" && url.pathname === "/submit") {
      if (origin !== allowedOrigin) {
        throw new HttpError(403, "This origin is not allowed.");
      }
      response.writeHead(204, corsHeaders(origin));
      return response.end();
    }

    if (request.method !== "POST" || url.pathname !== "/submit") {
      throw new HttpError(404, "Not found.");
    }

    if (origin !== allowedOrigin) {
      throw new HttpError(403, "This origin is not allowed.");
    }

    const input = await readBody(request);
    const submission = validateSubmission(input);

    if (submission.spam) {
      if (wantsJson(request)) {
        return sendJson(response, 200, { ok: true }, origin);
      }
      response.writeHead(303, { ...corsHeaders(origin), Location: successUrl });
      return response.end();
    }

    enforceRateLimit(request);
    const deliveryId = await deliverEmail(submission);
    console.info("Website form delivered", {
      deliveryId,
      formType: submission.formType,
    });

    if (wantsJson(request)) {
      return sendJson(response, 200, { ok: true }, origin);
    }

    response.writeHead(303, { ...corsHeaders(origin), Location: successUrl });
    return response.end();
  } catch (error) {
    const status = error instanceof HttpError ? error.status : 500;
    const message =
      error instanceof HttpError
        ? error.message
        : "The message could not be sent. Please try again.";

    if (!(error instanceof HttpError)) {
      console.error("Website form request failed", {
        error: error instanceof Error ? error.name : "UnknownError",
      });
    }

    if (wantsJson(request)) {
      return sendJson(response, status, { ok: false, error: message }, origin);
    }

    return sendHtml(response, status, "Message not sent", message, origin);
  }
});

server.listen(port, "0.0.0.0", () => {
  console.info(`Jenny website form service listening on port ${port}`);
});
