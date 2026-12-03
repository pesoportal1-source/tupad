'use strict';
// Small, dependency-free A4 portrait applicant report. Exactly six applicant columns.
function safe(value){
  return String(value??'').normalize('NFKD').replace(/[^\x20-\x7e]/g,'?').replace(/[\\()]/g,c=>'\\'+c);
}
function lines(value,chars){
  const words=String(value??'-').split(/\s+/).filter(Boolean),out=[];let current='';
  for(const word of words){
    const piece=current?current+' '+word:word;
    if(piece.length<=chars){current=piece;continue;}
    if(current)out.push(current);
    if(word.length>chars){
      for(let i=0;i<word.length;i+=chars){
        const segment=word.slice(i,i+chars);
        if(i+chars<word.length)out.push(segment);
        else current=segment;
      }
    } else current=word;
  }
  if(current)out.push(current);
  return out.length?out:['-'];
}
function createApplicantsTablePdf(rows,applied={}){
  const columns=[
    ['name','Name',120,25],['gender','Gender',44,9],['age','Age',29,4],
    ['address','Address',143,30],['contactNumber','Contact number',83,17],['program','Program selected',116,24]
  ];
  const width=columns.reduce((a,c)=>a+c[2],0),left=28,rowHeight=12,pages=[];
  let y,stream=[],page=1;
  const text=(label,x,pos,size=8)=>stream.push('BT /F1 '+size+' Tf 1 0 0 1 '+x+' '+pos+' Tm ('+safe(label)+') Tj ET');
  const rule=pos=>stream.push(left+' '+pos+' m '+(left+width)+' '+pos+' l S');
  function begin(){
    stream=[];text('ROSARIO PESO / TUPAD APPLICANTS REPORT',left,807,13);
    text('Page '+page,510,807);
    text(Object.entries(applied).filter(([,v])=>v).map(([k,v])=>k+': '+v).join('  |  ').slice(0,102),left,786,8);
    let x=left;
    rule(767);
    for(const [key,label,w] of columns){text(label,x+2,753,8);x+=w;}
    rule(746);y=733;
  }
  function end(){pages.push(stream.join('\n')+'\n');page++;}
  begin();
  const records=rows.length?rows:[{name:'No matching applicants',gender:'',age:'',address:'',program:'',contactNumber:''}];
  // Exactly one physical row per applicant. Truncate long cells to keep portrait layout readable.
  for(const row of records){
    const values=columns.map(([key,label,w,chars])=>{
      const raw=String(row[key]??'-').replace(/\s+/g,' ').trim()||'-';
      return raw.length<=chars?raw:raw.slice(0,Math.max(0,chars-3))+'...';
    });
    const height=rowHeight+8;
    if(y-height<46){end();begin();}
    let x=left;
    for(let i=0;i<columns.length;i++){
      text(values[i],x+2,y,8);
      x+=columns[i][2];
    }
    y-=height;rule(y+5);
  }
  end();
  const objectCount=2+pages.length*2+1,objects=[];
  objects.push('<< /Type /Catalog /Pages 2 0 R >>');
  objects.push('<< /Type /Pages /Kids ['+pages.map((_,i)=>3+i*2+' 0 R').join(' ')+'] /Count '+pages.length+' >>');
  const fontId=objectCount;
  pages.forEach((s,i)=>{
    objects.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 '+fontId+' 0 R >> >> /Contents '+(4+i*2)+' 0 R >>');
    objects.push('<< /Length '+Buffer.byteLength(s)+' >>\nstream\n'+s+'endstream');
  });
  objects.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  let output='%PDF-1.4\n';const offsets=[0];
  for(let i=0;i<objects.length;i++){offsets.push(Buffer.byteLength(output));output+=(i+1)+' 0 obj\n'+objects[i]+'\nendobj\n';}
  const start=Buffer.byteLength(output);
  output+='xref\n0 '+(objects.length+1)+'\n0000000000 65535 f \n'+offsets.slice(1).map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('');
  output+='trailer\n<< /Size '+(objects.length+1)+' /Root 1 0 R >>\nstartxref\n'+start+'\n%%EOF\n';
  return Buffer.from(output,'ascii');
}
module.exports={createApplicantsTablePdf};
