const defaultFieldSchema = Object.freeze([
  {
    name: "number",
    label: "Credit card last 4 digits",
    type: "text",
    pattern: "^\\d{4}$",
    maxLength: 4,
    required: true,
    placeholder: "Last 4 digits",
    helpText: "Enter the last 4 digits printed on your card.",
  },
  {
    name: "customerNumber",
    label: "Registered mobile",
    type: "tel",
    pattern: "^[6-9]\\d{9}$",
    maxLength: 10,
    required: true,
    placeholder: "Mobile number",
    helpText: "Use the mobile number registered with the card.",
  },
  {
    name: "pincode",
    label: "PIN code",
    type: "text",
    pattern: "^\\d{6}$",
    maxLength: 6,
    required: false,
    placeholder: "6-digit PIN code",
    helpText: "Optional.",
  },
]);

module.exports = { defaultFieldSchema };

