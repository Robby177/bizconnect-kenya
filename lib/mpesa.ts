import { Buffer } from "node:buffer";

function required(name: string) {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Missing server configuration: ${name}`);
  return value;
}

export function normalizeKenyanPhone(input: string) {
  const digits = input.replace(/[^0-9]/g, "");
  const phone = digits.startsWith("0") ? `254${digits.slice(1)}` : digits.startsWith("254") ? digits : digits;
  if (!/^254[17][0-9]{8}$/.test(phone)) {
    throw new Error("Enter a valid Kenyan mobile number, for example 0712345678.");
  }
  return phone;
}

function timestampEAT() {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Nairobi", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
  }).formatToParts(new Date());
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? "";
  return `${part("year")}${part("month")}${part("day")}${part("hour")}${part("minute")}${part("second")}`;
}

export async function initiateBizConnectFee(phoneNumber: string, accountReference: string) {
  const key = required("DARAJA_CONSUMER_KEY");
  const secret = required("DARAJA_CONSUMER_SECRET");
  const passkey = required("DARAJA_PASSKEY");
  const shortcode = required("DARAJA_SHORTCODE");
  const till = required("DARAJA_TILL_NUMBER");
  const baseUrl = process.env.DARAJA_ENV?.trim().toLowerCase() === "production"
    ? "https://api.safaricom.co.ke"
    : "https://sandbox.safaricom.co.ke";
  const appUrl = required("NEXT_PUBLIC_APP_URL").replace(/\/$/, "");
  const callbackToken = required("MPESA_CALLBACK_TOKEN");
  const timestamp = timestampEAT();
  const password = Buffer.from(`${shortcode}${passkey}${timestamp}`).toString("base64");

  const authResponse = await fetch(`${baseUrl}/oauth/v1/generate?grant_type=client_credentials`, {
    headers: { Authorization: `Basic ${Buffer.from(`${key}:${secret}`).toString("base64")}` },
    cache: "no-store",
  });
  const authData = await authResponse.json().catch(() => ({}));
  if (!authResponse.ok || !authData.access_token) {
    throw new Error("M-Pesa authentication failed. Check the Daraja credentials and environment.");
  }

  const callback = new URL("/api/mpesa/callback", appUrl);
  callback.searchParams.set("token", callbackToken);
  const pushResponse = await fetch(`${baseUrl}/mpesa/stkpush/v1/processrequest`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${authData.access_token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      BusinessShortCode: shortcode,
      Password: password,
      Timestamp: timestamp,
      TransactionType: "CustomerBuyGoodsOnline",
      Amount: 100,
      PartyA: phoneNumber,
      PartyB: till,
      PhoneNumber: phoneNumber,
      CallBackURL: callback.toString(),
      AccountReference: accountReference,
      TransactionDesc: "BizConnect Fee",
    }),
    cache: "no-store",
  });
  const pushData = await pushResponse.json().catch(() => ({}));
  if (!pushResponse.ok || String(pushData.ResponseCode ?? "") !== "0" || !pushData.CheckoutRequestID) {
    throw new Error(pushData.errorMessage || pushData.ResponseDescription || pushData.ResponseDesc || "Safaricom could not start the payment prompt.");
  }
  return {
    merchantRequestId: String(pushData.MerchantRequestID ?? ""),
    checkoutRequestId: String(pushData.CheckoutRequestID),
    responseDescription: String(pushData.ResponseDescription ?? "Payment request sent."),
  };
}
