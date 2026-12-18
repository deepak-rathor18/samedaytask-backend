const PDFDocument = require("pdfkit");
function createReceiptStream(transaction) {
  const doc = new PDFDocument({ size: "A4", margin: 50 });
  doc.font("Helvetica-Bold").fontSize(20).text("SameDay BBPS Payment Receipt");
  doc.moveDown();
  doc.font("Helvetica").fontSize(11);
  doc.text(`Transaction reference: ${transaction.transactionReference}`);
  doc.text(`Product: ${transaction.productName}`);
  doc.text(`Customer: ${transaction.customerName}`);
  doc.text(`Card: ${transaction.maskedCardNumber}`);
  doc.text(`Status: ${transaction.status}`);
  doc.text(`Amount: INR ${transaction.amount}`);
  doc.text(`Base charge: INR ${transaction.baseCharge ?? 0}`);
  doc.text(`GST: INR ${transaction.gstAmount ?? 0}`);
  doc.text(`Total charge: INR ${transaction.totalCharge ?? 0}`);
  if (transaction.bbpsPaymentOrderId) doc.text(`BBPS order ID: ${transaction.bbpsPaymentOrderId}`);
  if (transaction.operatorReference) doc.text(`Operator reference: ${transaction.operatorReference}`);
  doc.moveDown();
  doc.text("This receipt confirms a successfully processed transaction.");
  doc.end();
  return doc;
}

module.exports = { createReceiptStream };
