// ---------------------------------------------------------------------------
// "Customer must enter at checkout" field sets.
//
// Admins pick one of these per PRODUCT (products.inputType) and, as a DEFAULT
// for the whole game (games.inputType). The checkout page then shows exactly
// the inputs the customer has to fill in.
//
// Keep this list in sync with the admin app:
//   app/src/main/java/com/amisayem/tasamtopupadmin/Models.kt → object Product
// ---------------------------------------------------------------------------

export const FIELD_OPTIONS = [
  {
    value: "uid",
    label: "UID / Player ID only",
    hint: "শুধু গেম UID / Player ID লাগবে",
    fields: ["gameUid"],
    secrets: [],
  },
  {
    value: "uid_name",
    label: "UID + In-game Name",
    hint: "UID এবং ইন-গেম নাম দুটোই লাগবে",
    fields: ["gameUid", "gameName"],
    secrets: [],
  },
  {
    value: "user_pass",
    label: "User + Password",
    hint: "লগইন ইউজার এবং পাসওয়ার্ড (এনক্রিপ্টেড)",
    fields: ["gameUid", "loginPassword"],
    secrets: ["loginPassword"],
  },
  {
    value: "email_pass",
    label: "Email + Password",
    hint: "অ্যাকাউন্ট ইমেইল এবং পাসওয়ার্ড (এনক্রিপ্টেড)",
    fields: ["gameUid", "emailPassword"],
    secrets: ["emailPassword"],
  },
  {
    value: "number_pass",
    label: "Number + Password",
    hint: "প্লেয়ার আইডি/নম্বর + পাসওয়ার্ড (এনক্রিপ্টেড)",
    fields: ["gameUid", "gamePassword"],
    secrets: ["gamePassword"],
  },
];

/** Legacy alias kept so older products keep working. */
const ALIASES = { email_name: "email_pass", "": "uid" };

export function normalizeInputType(v) {
  const raw = String(v || "").trim();
  const val = ALIASES[raw] || raw;
  return FIELD_OPTIONS.some((o) => o.value === val) ? val : "uid";
}

export function fieldConfig(inputType) {
  const val = normalizeInputType(inputType);
  return FIELD_OPTIONS.find((o) => o.value === val) || FIELD_OPTIONS[0];
}

/** Which extra inputs must be shown at checkout for this product. */
export function checkoutFields(inputType) {
  return fieldConfig(inputType).fields;
}

/** True when the product needs a secret (password) value. */
export function needsSecret(inputType) {
  return fieldConfig(inputType).secrets.length > 0;
}
