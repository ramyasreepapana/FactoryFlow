import PDFDocument from 'pdfkit';

/**
 * Generates an A4 GST Tax Invoice PDF matching Indian GST compliance rules.
 */
export function generateInvoicePdf(invoice, stream) {
  const doc = new PDFDocument({
    size: 'A4',
    margin: 40,
    info: {
      Title: `Invoice ${invoice.invoiceNumber}`,
      Author: 'FactoryFlow',
      Subject: 'Tax Invoice',
    },
  });

  doc.pipe(stream);

  // Header banner
  doc.rect(40, 40, 515, 60).fill('#0f172a');
  doc.fillColor('#ffffff').fontSize(18).font('Helvetica-Bold').text('TAX INVOICE', 55, 52);
  doc.fontSize(9).font('Helvetica').fillColor('#94a3b8').text('Original for Recipient | GSTIN Compliant', 55, 75);

  doc.fillColor('#ffffff').fontSize(12).font('Helvetica-Bold').text('FactoryFlow Foods', 360, 52, { align: 'right', width: 180 });
  doc.fontSize(8).font('Helvetica').fillColor('#cbd5e1').text('Centre for Digital Infrastructure Demo Factory\nTiruchirappalli, Tamil Nadu - 620015', 360, 68, { align: 'right', width: 180 });

  doc.moveDown(3);

  // Metadata boxes
  const metaY = 115;
  doc.rect(40, metaY, 250, 95).strokeColor('#e2e8f0').stroke();
  doc.rect(305, metaY, 250, 95).strokeColor('#e2e8f0').stroke();

  // Left box: Invoice Details
  doc.fillColor('#0f172a').fontSize(9).font('Helvetica-Bold').text('INVOICE DETAILS', 50, metaY + 8);
  doc.font('Helvetica').fontSize(8).fillColor('#334155');
  doc.text(`Invoice Number: ${invoice.invoiceNumber}`, 50, metaY + 24);
  doc.text(`Date of Issue: ${new Date(invoice.invoiceDate).toLocaleDateString('en-IN')}`, 50, metaY + 38);
  doc.text(`Financial Year: ${invoice.financialYear}`, 50, metaY + 52);
  doc.text(`Place of Supply: ${invoice.placeOfSupply} (Code ${invoice.placeOfSupplyCode})`, 50, metaY + 66);
  doc.text(`Supply Type: ${invoice.supplyType.replace('_', ' ')}`, 50, metaY + 80);

  // Right box: Bill To / Ship To
  doc.fillColor('#0f172a').fontSize(9).font('Helvetica-Bold').text('BILLED & SHIPPED TO', 315, metaY + 8);
  doc.font('Helvetica').fontSize(8).fillColor('#334155');
  doc.font('Helvetica-Bold').text(invoice.customerNameSnapshot || invoice.customer.name, 315, metaY + 24);
  doc.font('Helvetica').text(`GSTIN: ${invoice.customerGstinSnapshot || invoice.customer.gstin || 'Unregistered'}`, 315, metaY + 38);
  doc.text(invoice.billingAddressSnapshot || invoice.customer.billingAddress, 315, metaY + 52, { width: 230, height: 35 });

  // Items Table Header
  const tableTop = 225;
  doc.rect(40, tableTop, 515, 22).fill('#f1f5f9');
  doc.fillColor('#0f172a').fontSize(8).font('Helvetica-Bold');
  doc.text('#', 45, tableTop + 6, { width: 20 });
  doc.text('Item & HSN', 70, tableTop + 6, { width: 170 });
  doc.text('Qty (Pkt)', 245, tableTop + 6, { width: 45, align: 'right' });
  doc.text('Rate', 295, tableTop + 6, { width: 45, align: 'right' });
  doc.text('Taxable', 345, tableTop + 6, { width: 50, align: 'right' });
  doc.text(invoice.supplyType === 'INTRA_STATE' ? 'CGST+SGST' : 'IGST', 400, tableTop + 6, { width: 60, align: 'right' });
  doc.text('Total', 465, tableTop + 6, { width: 80, align: 'right' });

  // Table rows
  let rowY = tableTop + 24;
  doc.font('Helvetica').fontSize(8).fillColor('#1e293b');

  invoice.items.forEach((item, index) => {
    const cgstVal = Number(item.cgstAmount || 0);
    const sgstVal = Number(item.sgstAmount || 0);
    const igstVal = Number(item.igstAmount || 0);
    const cgstRate = Number(item.cgstRate || 0);
    const sgstRate = Number(item.sgstRate || 0);
    const gstRate = Number(item.gstRate || 0);

    const taxDisplay = isIntra
      ? `${(cgstVal + sgstVal).toFixed(2)} (${(cgstRate + sgstRate).toFixed(1)}%)`
      : `${igstVal.toFixed(2)} (${gstRate.toFixed(1)}%)`;

    doc.text(String(index + 1), 45, rowY + 5, { width: 20 });
    doc.text(`${item.productNameSnapshot || item.product.name}\nHSN: ${item.hsnCodeSnapshot || item.product.hsnCode}`, 70, rowY + 5, { width: 170 });
    doc.text(String(item.quantity), 245, rowY + 5, { width: 45, align: 'right' });
    doc.text(`Rs.${Number(item.unitPrice).toFixed(2)}`, 295, rowY + 5, { width: 45, align: 'right' });
    doc.text(`Rs.${Number(item.taxableValue).toFixed(2)}`, 345, rowY + 5, { width: 50, align: 'right' });
    doc.text(`Rs.${taxDisplay}`, 400, rowY + 5, { width: 60, align: 'right' });
    doc.text(`Rs.${Number(item.lineTotal).toFixed(2)}`, 465, rowY + 5, { width: 80, align: 'right' });

    doc.rect(40, rowY + 28, 515, 0.5).strokeColor('#e2e8f0').stroke();
    rowY += 32;
  });

  // Summary box
  const summaryY = Math.max(rowY + 15, 380);
  doc.rect(320, summaryY, 235, 110).strokeColor('#e2e8f0').stroke();

  doc.font('Helvetica').fontSize(8).fillColor('#475569');
  doc.text('Taxable Subtotal:', 330, summaryY + 12);
  doc.text(`Rs.${Number(invoice.taxableValue).toFixed(2)}`, 440, summaryY + 12, { align: 'right', width: 105 });

  if (invoice.supplyType === 'INTRA_STATE') {
    doc.text(`CGST:`, 330, summaryY + 28);
    doc.text(`Rs.${Number(invoice.cgstAmount).toFixed(2)}`, 440, summaryY + 28, { align: 'right', width: 105 });

    doc.text(`SGST:`, 330, summaryY + 44);
    doc.text(`Rs.${Number(invoice.sgstAmount).toFixed(2)}`, 440, summaryY + 44, { align: 'right', width: 105 });
  } else {
    doc.text(`IGST:`, 330, summaryY + 28);
    doc.text(`Rs.${Number(invoice.igstAmount).toFixed(2)}`, 440, summaryY + 28, { align: 'right', width: 105 });
  }

  doc.rect(320, summaryY + 64, 235, 0.5).strokeColor('#cbd5e1').stroke();
  doc.font('Helvetica-Bold').fontSize(10).fillColor('#0f172a');
  doc.text('Grand Total:', 330, summaryY + 76);
  doc.text(`Rs.${Number(invoice.totalAmount).toFixed(2)}`, 440, summaryY + 76, { align: 'right', width: 105 });

  doc.font('Helvetica').fontSize(8).fillColor('#64748b');
  doc.text(`Paid: Rs.${Number(invoice.paidAmount).toFixed(2)} | Balance: Rs.${Number(invoice.totalAmount - invoice.paidAmount - invoice.creditedAmount).toFixed(2)}`, 330, summaryY + 95);

  // Bank & Disclaimer Footer
  const footerY = 520;
  doc.rect(40, footerY, 515, 75).strokeColor('#e2e8f0').stroke();
  doc.font('Helvetica-Bold').fontSize(8).fillColor('#0f172a').text('BANK & PAYMENT DETAILS', 50, footerY + 8);
  doc.font('Helvetica').fontSize(8).fillColor('#475569');
  doc.text('Bank: State Bank of India | Account No: 33445566778 | IFSC: SBIN0001234', 50, footerY + 22);
  doc.text('Terms: Payment due within credit terms. Certified that particulars given above are true and correct.', 50, footerY + 36, { width: 340 });
  doc.font('Helvetica-Bold').text('For FactoryFlow Foods', 410, footerY + 22, { align: 'right', width: 130 });
  doc.font('Helvetica').fontSize(7).text('Authorised Signatory', 410, footerY + 54, { align: 'right', width: 130 });

  doc.end();
}
