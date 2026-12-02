"use strict";
const {PROGRAMS} = require("./programs");
function validateApplication(payload) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return "Invalid application payload.";
  }
  if (!Object.prototype.hasOwnProperty.call(PROGRAMS, payload.programKey)) {
    return "Please select a valid TUPAD program.";
  }
  if (!payload.data || typeof payload.data !== "object" || Array.isArray(payload.data)) {
    return "Application details are missing.";
  }
  const data = payload.data;
  if (typeof payload.submissionId !== "string" || !/^[a-zA-Z0-9_-]{8,110}$/.test(payload.submissionId)) {
    return "The application session is invalid. Please refresh the registration page and try again.";
  }
  if (Object.keys(data).length > 250) return "Too many application fields were submitted.";
  for (const [key, value] of Object.entries(data)) {
    if (typeof key !== "string" || key.length > 100) return "Invalid application field name.";
    if (typeof value === "string" && value.length > 1500) return "An application field exceeds the maximum length.";
    if (Array.isArray(value) && (value.length > 40 || value.some((item) => typeof item !== "string" || item.length > 300))) {
      return "An application selection contains invalid values.";
    }
    if (!Array.isArray(value) && typeof value !== "string") return "Application fields must contain text or selections.";
  }
  for (const field of ["surname", "firstName", "dateOfBirth", "contactNumber"]) {
    if (typeof data[field] !== "string" || !data[field].trim()) {
      return `Required field is missing: ${field}.`;
    }
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data.dateOfBirth)) {
    return "Please provide a valid date of birth.";
  }
  const birthDate = new Date(`${data.dateOfBirth}T00:00:00Z`);
  if (!Number.isFinite(birthDate.getTime()) || birthDate.toISOString().slice(0, 10) !== data.dateOfBirth || birthDate.getTime() > Date.now()) {
    return "Please enter a real date of birth that is not in the future.";
  }
  if (typeof data.email === "string" && data.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) {
    return "Please enter a valid email address.";
  }
  if (!/^[+0-9() .\-]{7,25}$/.test(data.contactNumber)) {
    return "Please enter a valid contact number.";
  }
  if (!Array.isArray(data.certify) || !data.certify.includes("Yes")) {
    return "Please confirm the Certification / Authorization section.";
  }
  if (typeof payload.signatureData !== "string" || !/^data:image\/png;base64,/.test(payload.signatureData)) {
    return "A valid applicant signature is required.";
  }
  if (payload.signatureData.length > 500_000) {
    return "The signature image is too large. Please clear it and sign again.";
  }
  try {
    const imageBytes = Buffer.from(payload.signatureData.slice("data:image/png;base64,".length), "base64");
    if (imageBytes.length < 100 || imageBytes.length > 375000 || imageBytes.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a") {
      return "The signature must be a valid PNG image.";
    }
  } catch { return "The signature image is not valid."; }
  return null;
}

module.exports={validateApplication};
