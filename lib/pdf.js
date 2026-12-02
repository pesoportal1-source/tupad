"use strict";
function escapePdf(value) {
  return String(value??'').normalize('NFKD').replace(/[^\x20-\x7e]/g,'?').replace(/[\\()]/g,c=>'\\'+c).slice(0,165);
}
function createReceiptPdf(app) {
  const clipped = value => String(value || '').length > 68 ? String(value).slice(0,65) + '...' : String(value || '');
  const lines=[
    ['ROSARIO PESO  /  TUPAD APPLICATION',21,690],
    ['APPLICATION ACKNOWLEDGMENT  -  NOT AN APPROVAL',12,650],
    [`Reference number: ${app.reference_number}`,13,597],
    [`Applicant: ${clipped(app.applicant_name)}`,12,564],
    [`Selected program: ${clipped(app.program_title)}`,11,531],
    [`Submitted: ${new Date(app.created_at).toISOString().slice(0,16).replace('T',' ')} UTC`,11,498],
    ['Status on receipt: Received for PESO review',11,465],
    ['This receipt confirms successful electronic submission only.',10,404],
    ['It does not confirm eligibility, selection, or benefits.',10,386],
    ['Please contact Rosario PESO for questions about your application.',10,349],
    ['Keep this acknowledgment for your personal records.',10,331]
  ];
  let stream='BT\n';
  for(const [s,size,y] of lines) stream+=`/F1 ${size} Tf 54 ${y} Td (${escapePdf(s)}) Tj 0 0 Td\n`;
  stream+='ET\n';
  // PDF text positioning uses an absolute text matrix; set it explicitly for each line.
  stream='BT\n'+lines.map(([s,size,y])=>`/F1 ${size} Tf 1 0 0 1 54 ${y} Tm (${escapePdf(s)}) Tj`).join('\n')+'\nET\n';
  const objects=[
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    `<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}endstream`
  ];
  let out='%PDF-1.4\n'; const offsets=[0];
  for(let i=0;i<objects.length;i++) {offsets.push(Buffer.byteLength(out));out+=`${i+1} 0 obj\n${objects[i]}\nendobj\n`;}
  const start=Buffer.byteLength(out);
  out+=`xref\n0 ${objects.length+1}\n0000000000 65535 f \n`+offsets.slice(1).map(pos=>`${String(pos).padStart(10,'0')} 00000 n \n`).join('');
  out+=`trailer\n<< /Size ${objects.length+1} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF\n`;
  return Buffer.from(out,'ascii');
}
module.exports={createReceiptPdf};
