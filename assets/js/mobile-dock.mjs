const link=document.querySelector('[data-kc-favourites]');
if(link)link.addEventListener('click',event=>{
 if(event.defaultPrevented||event.button!==0||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
 if(link.dataset.kcFavourites==='home'){
  const opener=document.getElementById('open-member-favourites');
  if(opener&&typeof opener.click==='function'){event.preventDefault();opener.click();}
 }else{
  const library=document.getElementById('personal-library');
  if(!library||library.hidden){event.preventDefault();document.getElementById('availability')?.scrollIntoView({block:'center'});}
 }
});
