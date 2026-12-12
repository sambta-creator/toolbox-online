function showNotice(id,msg,error=false){
  const el=document.getElementById(id);
  if(!el)return;
  el.textContent=msg;
  el.classList.add('show');
  el.classList.toggle('error',error);
}
function downloadBlob(blob,name){
  if(!blob)return;
  const a=document.createElement('a');
  const url=URL.createObjectURL(blob);
  a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}