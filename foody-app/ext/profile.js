/* v0.28 · 首页删减、Profile 重做。覆盖 index.html 里的同名函数，方便合并新版。 */
HOME=function(){return `${tripCard()}<div class="topbar stg"><button class="search press" data-act="search">${ic("search",20)}Search a place or dish</button></div>
  <div class="hero" id="hero">
    <section class="hcard">${BOWL}<h2 style="margin-top:34px">What to eat?</h2>
      <button class="wbtn press" style="margin-top:auto;margin-bottom:22px" data-act="start">Start picking</button></section>
  </div>
  <div class="sechead"><h3>Pick for you</h3><button class="link" data-act="lists">See all</button></div>
  <div class="picks stg">${LISTDEF.map(listCard).join("")}</div>`};

const AVATAR_BLANK=`<svg viewBox="0 0 96 96" fill="none" stroke="#1C241F" stroke-width="3" stroke-linecap="round" aria-hidden="true"><circle cx="48" cy="38" r="16"/><path d="M20 82 C22 62 34 56 48 56 C62 56 74 62 76 82"/></svg>`;

PROFILE=function(){const p=prefs(),cards=U.cards||[];
  return `<h1 style="margin-top:14px">Profile</h1>
  <div class="pcard"><button class="share press" data-act="share" aria-label="Share">${ic("share",20)}</button>
    <label class="avup press" aria-label="Upload your photo">${U.avatar?`<img src="${U.avatar}" alt="Your photo">`:AVATAR_BLANK}<input type="file" accept="image/*" id="avfile"></label>
    <h2>${PERSONA.name}</h2>${U.avatar?"":`<p class="line">Tap the circle to add your photo</p>`}
    <button class="small press" data-act="quiz">Retake</button></div>
  <div class="stats"><div><b class="num">${U.history.length}</b><small>meals</small></div><div><b class="num">${new Set(U.history.map(h=>h.n)).size}</b><small>places tried</small></div><div><b class="num">${p.heat?HEAT[p.heat][0].split(" ")[0]:"None"}</b><small>spice level</small></div></div>
  <div class="rows"><button class="prow" data-favs>Saved places<span>${U.liked.length} ›</span></button><button class="prow" data-act="history">History<span>${U.history.length} meals ›</span></button><button class="prow" data-act="settings">Settings<span>›</span></button></div>
  <div class="sechead"><h3>Your cards</h3></div>
  ${cards.length?`<div class="cardgrid">${cards.map(c=>`<button class="mycard press"${PLACE[c.n]?` data-place="${esc(c.n)}"`:""}><img src="${c.img}" alt=""${PLACE[c.n]?` data-photo="${esc(c.n)}"`:""}><b>${esc(c.title)}</b>${c.title===c.n?"":`<small>${esc(c.n)}</small>`}</button>`).join("")}</div>`
    :`<p class="hint">Pick a place and its card lands here.</p>`}`};

/* 头像：居中裁成 256px，只存本机 */
$("view").addEventListener("change",e=>{if(e.target.id!=="avfile")return;const f=e.target.files[0];if(!f)return;
  const url=URL.createObjectURL(f),im=new Image(),fail=()=>{URL.revokeObjectURL(url);toast("Couldn't read that photo. Try another one.")};
  im.onerror=fail;im.onload=()=>{const s=Math.min(im.width,im.height),c=document.createElement("canvas");c.width=c.height=256;
    c.getContext("2d").drawImage(im,(im.width-s)/2,(im.height-s)/2,s,s,0,0,256,256);URL.revokeObjectURL(url);
    U.avatar=c.toDataURL("image/jpeg",.85);save();render()};
  im.src=url});

/* "me" = 回到 Profile 标签（收藏页和详情页的返回） */
{const _show=show;show=function(s){if(s==="me"){S.screen="home";S.stack=[];return setTab("profile")}_show(s)}}
/* 从 Profile 打开餐厅详情：详情页属于 home 标签 */
$("view").addEventListener("click",e=>{if(S.tab!=="profile"||!e.target.closest("[data-place]"))return;S.tab="home";S.screen="me";S.stack=[]},true);
