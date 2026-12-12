document.getElementById('year').textContent=new Date().getFullYear();
document.querySelectorAll('.filter').forEach(btn=>btn.addEventListener('click',()=>{
  document.querySelectorAll('.filter').forEach(b=>b.classList.toggle('active',b===btn));
  filterTools();
}));
document.getElementById('searchTools').addEventListener('input',filterTools);
function filterTools(){
  const q=document.getElementById('searchTools').value.toLowerCase();
  const active=document.querySelector('.filter.active');
  const cat=active?active.dataset.filter:'Todas';
  document.querySelectorAll('.tool-card').forEach(card=>{
    const okCategory=cat==='Todas'||card.dataset.category===cat;
    const okSearch=!q||(card.dataset.search+' '+card.innerText).toLowerCase().includes(q);
    card.style.display=okCategory&&okSearch?'flex':'none';
  });
}