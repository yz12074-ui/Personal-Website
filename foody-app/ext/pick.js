/* v0.28 · 选店动画收尾：背景渐隐 → 卡片旋转缩小飞进 Profile → spark。index.html 的 gacha() 调用它。 */
function flyToProfile(ov,o,then){
  const n=o.place||(o.sub||"").split(" · ")[0];
  U.cards=[{n,title:o.title,img:o.img,t:Date.now()},...(U.cards||[]).filter(c=>c.n!==n||c.title!==o.title)].slice(0,30);save();
  const ph=$("phone"),bar=$("tabbar"),tab=bar.querySelector('[data-tab="profile"]'),front=ov.querySelector(".fl-front");
  let spark,finished=false;
  const done=()=>{if(finished)return;finished=true;ov.remove();fly?.remove();spark?.remove();bar.style.zIndex="";then?then():render()};
  if(!front||!front.animate){var fly;return done()}
  const pr=ph.getBoundingClientRect(),s=pr.width/ph.offsetWidth,r=ov.querySelector(".fl-card").getBoundingClientRect();
  const x=(r.left+r.width/2-pr.left)/s,y=(r.top+r.height/2-pr.top)/s;
  var fly=front.cloneNode(true);fly.className="flycard fl-front";fly.style.left=x-106+"px";fly.style.top=y-143+"px";
  ph.append(fly);front.style.visibility="hidden";
  bar.classList.remove("hide");bar.style.zIndex=91;
  /* tabbar 滑上来之后的位置（offset* 不受 transform 影响，水平用居中推算） */
  const tx=(ph.offsetWidth-bar.offsetWidth)/2+tab.offsetLeft+tab.offsetWidth/2,ty=bar.offsetTop+bar.offsetHeight/2;
  ov.animate([{opacity:1},{opacity:0}],{duration:520,fill:"forwards"});
  fly.animate([{transform:"none"},{offset:.3,transform:"translate(0,-22px) rotate(-8deg) scale(1.04)"},{transform:`translate(${tx-x}px,${ty-y}px) rotate(360deg) scale(.08)`}],
    {delay:420,duration:850,easing:"cubic-bezier(.55,0,.35,1)",fill:"forwards"}).finished.then(()=>{
      fly.remove();
      spark=document.createElementNS("http://www.w3.org/2000/svg","svg");spark.setAttribute("class","flyspark");spark.setAttribute("viewBox","-48 -48 96 96");spark.setAttribute("aria-hidden","true");
      spark.innerHTML=Array.from({length:8},(_,i)=>`<path d="M0 -24 L0 -40" transform="rotate(${i*45})"/>`).join("");
      spark.style.left=tx+"px";spark.style.top=ty+"px";ph.append(spark);
      tab.animate([{transform:"scale(1)"},{transform:"scale(1.25)"},{transform:"scale(.94)"},{transform:"scale(1)"}],{duration:460,easing:"ease-out"});
      spark.animate([{transform:"scale(.3)",opacity:1},{offset:.6,transform:"scale(1.1)",opacity:1},{transform:"scale(1.35)",opacity:0}],{duration:560,easing:"cubic-bezier(.2,.8,.3,1)",fill:"forwards"})
        .finished.then(()=>setTimeout(done,120),done)},done);
  setTimeout(done,3200); /* 后台标签页里动画不结束时的兜底 */
}
