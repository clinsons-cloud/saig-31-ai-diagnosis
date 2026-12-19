'use strict';
function icon(name,size=18){
 const lines={
  sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>',
  moon:'<path d="M20 14A8.5 8.5 0 0 1 10 4a8.6 8.6 0 1 0 10 10Z"/><path d="M17 3v4m-2-2h4"/>',
  phone:'<path d="M6.5 3H4a1.5 1.5 0 0 0-1.5 1.7C3.8 15 9 20 19.3 21.5a1.5 1.5 0 0 0 1.7-1.6V17a1.4 1.4 0 0 0-1-1.3l-4.2-1.4a1.5 1.5 0 0 0-1.6.4l-1.6 1.5a16 16 0 0 1-5-5l1.6-1.6a1.4 1.4 0 0 0 .3-1.5L8 4a1.4 1.4 0 0 0-1.5-1Z"/><path d="M14 3c3.9 1 6 3 7 7m-7-3c1.6.4 2.6 1.4 3 3"/>',
  mic:'<rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2m-7 9v3m-4 0h8"/>',
  stop:'<rect x="6" y="6" width="12" height="12" fill="currentColor" rx="2"/>',
  archive:'<path d="M3 7v13h18V7M2 3h20v4H2Zm7 9h6"/>',
  right:'<path d="M4 12h16m-6 6 6-6-6-6"/>',
  left:'<path d="M20 12H4m6 6-6-6 6-6"/>',
  check:'<path d="m4 12 5 5L20 6"/>',
  timer:'<circle cx="12" cy="13" r="8.5"/><path d="M12 8v5l3 1M9 2h6"/>',
  note:'<path d="M14 2H5v20h14V7l-5-5Zm0 1v5h5m-10 4h6m-6 5h4"/>',
  link:'<path d="M10 5l2-2a6 6 0 0 1 8 9l-3 3M7 9l-3 3a6 6 0 0 0 8 9l2-2M8 16l8-8"/>',
  download:'<path d="M12 2v13m-5-5 5 5 5-5M4 16v5h16v-5"/>'
 };
 return '<svg class="lineIcon" width="'+size+'" height="'+size+'" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+lines[name]+'</svg>';
}
function makeThemeButtons(){
 const group=document.getElementById('theme');
 group.innerHTML=['sun','moon'].map((name,i)=>{
   const label=i?'切换为深色':'切换为浅色';
   return '<button type="button" data-act="theme" data-i="'+i+'" aria-label="'+label+'" title="'+label+'">'+icon(name,18)+'</button>';
 }).join('');
 function select(mode){
   document.documentElement.dataset.mode=mode;
   for(const b of group.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.i===(mode==='dark'?'1':'0')));
   try{localStorage.setItem('theme31',mode)}catch{}
 }
 let mode;
 try{mode=localStorage.getItem('theme31')}catch{}
 if(!['light','dark'].includes(mode))mode=matchMedia('(prefers-color-scheme:dark)').matches?'dark':'light';
 select(mode);
 group.addEventListener('click',e=>{
   const b=e.target.closest('[data-act="theme"]');
   if(b)select(b.dataset.i==='1'?'dark':'light');
 });
}
makeThemeButtons();
