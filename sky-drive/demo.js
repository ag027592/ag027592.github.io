'use strict';
const host='music-recommendation.ele260036.projects.jetstream-cloud.org';
const $=id=>document.getElementById(id);
const states={ready:'可以講台語',wait:'桌面準備中',busy:'正在辨識…',off:'麥克風尚未開啟'};
const state=txt=>$('state').textContent=txt;
const notice=txt=>{$('notice').hidden=!txt;$('notice').textContent=txt||''};
function badge(s,on=false){$('status').textContent=s;$('status').classList.toggle('on',on)}
function led(s,on=false){$('live').textContent=s;$('live').classList.toggle('on',on)}
let sock=null,ready=null,connected=false,frameUrl=null,pending=null,busy=false,run=0;
let context,stream,node,source,output,speaking=false,pausedUntil=0,volume=0,readAloud=true,replaying=false,playSeq=0;
let captureBusy=false,speech=[],pre=[],heard=false,quiet=0,loud=0,noise=.002;
let finishPlayback=null,dropAudio=false;
function meter(){
 const ctx=$('level').getContext('2d');ctx.clearRect(0,0,188,68);
 for(let i=0;i<21;i++){
   const h=stream?Math.min(62,6+Math.min(1,volume*12)*55*(.35+.65*Math.abs(Math.sin(i*.48+performance.now()/160)))):7;
   ctx.fillStyle=stream?'#209d78':'#abc7be';ctx.beginPath();ctx.roundRect(8+i*8.6,34-h/2,5,h,2.5);ctx.fill();
 }
 requestAnimationFrame(meter);
}
meter();
function controls(){
  $('startText').textContent=stream?'暫停收音':connected?'開啟麥克風':'開始講台語';
  $('start').classList.toggle('active',Boolean(stream));
  $('start').disabled=captureBusy;
  $('end').hidden=!sock;
  document.querySelectorAll('[data-cue]').forEach(b=>b.disabled=busy);
  $('replay').hidden=Boolean(sock);
  $('replay').textContent=replaying?'停止示範':'看操作示範';
  $('send').disabled=busy;
  document.querySelectorAll('.chips button').forEach(b=>b.disabled=busy);
}
function sayStatus(){if(!busy&&!replaying)state(speaking&&stream?'朗讀中，可插話':speaking?'正在朗讀':stream?states.ready:states.off)}
function unlock(){
  context??=new (window.AudioContext||window.webkitAudioContext)();
  if(context.state==='suspended')context.resume().catch(()=>{});
}
function silence(){
  playSeq++;
  if(output){try{output.stop()}catch{}output=null}
  if(finishPlayback){finishPlayback();finishPlayback=null}
  speaking=false;pausedUntil=performance.now()+280;
}
async function play(bytes){
  silence();const ticket=playSeq;
  if(!context||context.state==='suspended')return;
  speaking=true;sayStatus();
  try{
    const decoded=await context.decodeAudioData(bytes.slice(0));
    if(ticket!==playSeq)return;
    const player=context.createBufferSource();
    output=player;player.buffer=decoded;player.connect(context.destination);
    await new Promise(resolve=>{finishPlayback=resolve;player.onended=resolve;player.start()});
  }catch{notice('語音播放受阻，請點「重聽」。')}
  finally{
    if(ticket===playSeq){output=null;finishPlayback=null;spokenEnd()}
  }
}
function spokenEnd(){speaking=false;pausedUntil=performance.now()+260;sayStatus()}
function part(tag,cls,txt){
 const el=document.createElement(tag);el.className=cls;el.textContent=txt;return el;
}
function log(user,text,tag,audio){
  $('welcome').hidden=true;
  const card=part('div',user?'entry you':'entry',''),line=part('div','meta',tag);
  card.append(line,part('p','',text));
  if(audio){
    const b=part('button','','重聽');
    b.onclick=()=>{if(!replaying){unlock();play(audio)}};
    line.append(b);
  }
  const turns=$('turns');turns.append(card);
  if(turns.children.length>27)turns.children[1].remove();
  turns.scrollTop=turns.scrollHeight;
}
function resetLog(){document.querySelectorAll('.entry').forEach(el=>el.remove());$('welcome').hidden=false}
function showPic(url){
  const prev=frameUrl;
  frameUrl=url.startsWith('blob:')?url:null;
  $('screen').src=url;
  if(prev)URL.revokeObjectURL(prev);
}
function resetInput(){speech=[];pre=[];heard=false;quiet=0;loud=0;volume=0}
function stopMic(){
 if(node){node.port.onmessage=null;node.disconnect();node=null}
 if(source){source.disconnect();source=null}
 if(stream)stream.getTracks().forEach(t=>t.stop());
 stream=null;pending=null;dropAudio=false;resetInput();controls();sayStatus();
}
function leave(reason=''){
 run++;pending=null;busy=false;connected=false;ready=null;replaying=false;
 if(sock){const s=sock;sock=null;s.close()}
 silence();stopMic();controls();state(states.off);
 showPic('media/desktop.jpg');led('桌面預覽');badge('可重新開始');notice(reason);
}
async function receive(ev){
 if(ev.data instanceof Blob){showPic(URL.createObjectURL(ev.data));return}
 const msg=JSON.parse(ev.data);
 if(msg.type==='playlist'){updateSongs(msg.music);return}
 if(msg.type==='heard'){
    log(true,msg.text,msg.label+(msg.ms?' · '+msg.ms+' ms':''));state('準備回覆…');
 }else if(msg.type==='reply'){
    busy=false;controls();
    const clip=msg.audio?Uint8Array.from(atob(msg.audio),v=>v.charCodeAt(0)).buffer:null;
    log(false,msg.text,'SKY Drive',clip);
    if(msg.kind==='music'){
      if(music.picks.length&&msg.text.includes('三首予你')){
        const cards=part('div','shortlist','');
        music.picks.forEach((id,i)=>{
          const song=tracks.get(id);
          if(song)cards.append(part('span','',(i+1)+' · '+song.title));
        });
        $('turns').lastElementChild.append(cards);
      }
      const view=part('button','','查看曲目與清單 ↓');view.className='musicAction';
      view.onclick=goSongs;$('turns').lastElementChild.append(view);$('turns').scrollTop=$('turns').scrollHeight;
    }
    if(msg.kind==='stop'){stopMic();dropAudio=false;}
    if(pending){const queued=pending;pending=null;send(queued);return}
    if(dropAudio||heard){dropAudio=false;if(!heard)sayStatus();return}
    if(clip&&readAloud)await play(clip);
    sayStatus();
 }else if(msg.type==='error'){busy=false;notice(msg.message);controls();if(pending){const q=pending;pending=null;send(q)}else{dropAudio=false;resetInput();sayStatus()}}
 else if(msg.type==='ended')leave(msg.message);
}
function connect(){
 if(sock)return ready;
 connected=false;
 state(states.wait);badge('正在連接 A100');led('正在建立桌面');
 const s=new WebSocket('wss://'+host+'/v1/live');sock=s;
 ready=new Promise((resolve,reject)=>{
    const clock=setTimeout(()=>{if(sock===s&&!connected){reject(Error('連線逾時'));leave('暫時無法連線，可先看操作示範。')}},16000);
    s.onmessage=e=>{
      if(sock!==s)return;
      if(typeof e.data==='string'&&JSON.parse(e.data).type==='ready'){
        clearTimeout(clock);connected=true;led('即時桌面',true);badge('A100 已連線',true);
        if(music.saved.length)s.send('!resume:'+music.saved.join(','));
        controls();sayStatus();resolve();return;
      }
      receive(e);
    };
    s.onclose=()=>{
      clearTimeout(clock);reject(Error('連線中斷'));
      if(sock!==s)return;
      leave(connected?'本次桌面已結束。':'暫時無法連線，可先看操作示範。');
    };
 });
 controls();return ready;
}
function send(packet){
 if(!connected||sock?.readyState!==WebSocket.OPEN)return;
 if(busy){pending=packet;resetInput();state('等候上一句完成');return}
 dropAudio=false;
 silence();busy=true;notice('');state(states.busy);controls();resetInput();sock.send(packet);
}
async function useText(text){
 if(!text.trim()||busy)return;
 unlock();if(replaying)leave();notice('');silence();
 try{await connect();send(text.trim())}catch{}
}
function resample(chunks){
 const rate=context.sampleRate,total=chunks.length*1024,ratio=rate/16000;
 const input=new Float32Array(total);
 chunks.forEach((buf,i)=>input.set(buf,1024*i));
 const out=new Int16Array(Math.min(188000,Math.floor(total/ratio)));
 for(let n=0;n<out.length;n++){
   const from=Math.floor(n*ratio),to=Math.max(from+1,Math.floor((n+1)*ratio));
   let v=0;
   for(let j=from;j<to;j++)v+=input[j];
   out[n]=Math.max(-32767,Math.min(32767,32767*v/(to-from)));
 }
 return out.buffer;
}
function vad(chunk){
 if(!stream||!connected||(!heard&&performance.now()<pausedUntil)){resetInput();return}
 let sum=0;for(const n of chunk)sum+=n*n;
 const val=Math.sqrt(sum/chunk.length);
 volume=Math.max(val,volume*.75);
 const step=1000*chunk.length/context.sampleRate;
 const during=speaking&&!heard;
 const above=val>Math.max(during ? .022 : .008,Math.min(during ? .058 : .038,noise*(during?4.3:3.1)));
 if(!heard){
   pre.push(chunk);if(pre.length>Math.ceil(255/step))pre.shift();
   if(!above&&!during)noise=.97*noise+.03*val;
   loud=above?loud+step:Math.max(0,loud-2*step);
   if(loud>=(during?145:65)){
     if(speaking){silence();pausedUntil=0}
     if(busy)dropAudio=true;
     speech=pre;pre=[];heard=true;state(during?'已停止朗讀，咧聽你講':'咧聽你講…')
   }
 }else{
   speech.push(chunk);quiet=above?0:quiet+step;if(above)loud+=step;
   if(quiet>415||speech.length*step>11150){
     if(loud>=138)send(resample(speech));else{dropAudio=false;resetInput();sayStatus()}
   }
 }
}
async function start(){
 if(captureBusy)return;
 if(stream){stopMic();return}
 if(replaying)leave();
 unlock();silence();notice('');captureBusy=true;controls();
 const ticket=run;
 let mic;
 try{
   let online=connect();online.catch(()=>{});
   mic=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true,channelCount:1},video:false});
   await online;
   await context.audioWorklet.addModule('capture.js');
   if(run!==ticket||document.hidden){mic.getTracks().forEach(t=>t.stop());return}
   stream=mic;source=context.createMediaStreamSource(mic);
   node=new AudioWorkletNode(context,'sky-input',{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[1]});
   node.port.onmessage=e=>vad(e.data);
   source.connect(node);node.connect(context.destination);
   resetInput();noise=.002;sayStatus();
 }catch(e){
   mic?.getTracks().forEach(t=>t.stop());stopMic();
   if(ticket===run)notice('無法開啟麥克風。請在瀏覽器允許收音，或用文字和下方指令試用。');
 }finally{captureBusy=false;controls()}
}
async function preview(){
 if(replaying){leave();return}
 unlock();silence();notice('');resetLog();replaying=true;
 const current=++run;controls();led('預錄示範');state('播放實測片段');
 const rows=[['calc','拍開計算機','好，計算機拍開矣。'],['math','二加三','答案是 5。'],['slides','拍開簡報','簡報拍開矣。你會使講下一頁。'],['next','下一頁','好，後一頁。'],['home','轉去桌面','好，轉去桌面矣。']];
 try{
   for(const [key,prompt,answer] of rows){
     const [q,a]=await Promise.all(['question','answer'].map(t=>fetch('media/'+key+'-'+t+'.wav').then(r=>r.arrayBuffer())));
     if(current!==run)return;log(true,prompt,'示範指令');await play(q);
     if(current!==run)return;showPic('media/'+key+'.jpg');log(false,answer,'台語回覆',a);await play(a);
     if(current!==run)return;await new Promise(resolve=>setTimeout(resolve,580));
   }
 }finally{if(current===run){replaying=false;controls();sayStatus();led('桌面預覽')}}
}
$('form').onsubmit=e=>{e.preventDefault();useText($('typed').value);$('typed').value=''};
document.querySelectorAll('.chips button').forEach(b=>b.onclick=()=>useText(b.textContent));
$('start').onclick=start;$('end').onclick=()=>{leave();resetLog()};
$('replay').onclick=preview;
$('sound').onclick=()=>{readAloud=!readAloud;if(!readAloud)silence();$('sound').textContent=readAloud?'朗讀已開':'朗讀已關';$('sound').setAttribute('aria-pressed',String(readAloud));sayStatus()};
$('all').onclick=()=>$('help').showModal();$('about').onclick=()=>$('details').showModal();
$('expand').onclick=()=>{$('monitor').classList.toggle('big')};
document.addEventListener('keydown',e=>{if(e.key==='Escape'){$('monitor').classList.remove('big');if(!document.querySelector('dialog[open]')){silence();stopMic()}}});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&stream)stopMic()});
window.addEventListener('pagehide',()=>leave());
fetch('https://'+host+'/v1/health',{signal:AbortSignal.timeout(6000)}).then(r=>r.json()).then(d=>{if(!sock)badge(d.available?'A100 線上':'桌面使用中',d.available)}).catch(()=>{if(!sock)badge('可看預錄示範')});
controls();

const tracks=new Map();
function recalled(){
 try{return JSON.parse(sessionStorage.getItem('sky-songs')||'[]').filter(v=>typeof v==='string'&&/^[a-zA-Z0-9_-]{11}$/.test(v)).slice(0,18)}catch{return []}
}
let music={saved:recalled(),picks:[],selected:0};
function goSongs(){$('songs').scrollIntoView({behavior:'smooth',block:'start'})}
$('jump').onclick=goSongs;
function updateSongs(data){
 music=data;
 try{sessionStorage.setItem('sky-songs',JSON.stringify(data.saved))}catch{}
 render();
}
function trackLink(song){
 const a=part('a','',song.title+' ↗');
 a.href='https://www.youtube.com/watch?v='+song.id;
 a.target='_blank';a.rel='noopener noreferrer';return a;
}
function render(){
 for(const list of ['saved','picks']){
   const saved=list==='saved';
   const target=$(list);target.replaceChildren();
   if(!music[list].length){
     target.append(part('p','placeholder',saved?'加入曲目後，會依照選取順序排列。':'講一句想聽的音樂，或點選上方風格。'));
   }
   music[list].forEach((id,i)=>{
      const song=tracks.get(id);if(!song)return;
      const row=part('div','track'+(!saved&&music.selected===i?' current':''),'');
      const part1=part('div','','');
      part1.append(trackLink(song),part('small','',song.channel));
      const existed=music.saved.includes(id);
      const act=part('button','',saved?'移除':existed?'已加入':'加入 ＋');
      act.disabled=!saved&&existed;
      act.onclick=()=>useText(saved?'移除清單第'+(i+1)+'首':'加入第'+(i+1)+'首');
      row.append(part('span','',String(i+1).padStart(2,'0')),part1,act);
      target.append(row);
   });
 }
 $('count').textContent=music.saved.length;$('miniCount').textContent=music.saved.length;
 $('export').hidden=!music.saved.length;
 $('allSongs').hidden=!music.picks.length;
 $('group').textContent=music.picks.length?music.group+' · 3 首':tracks.size+' 首精選曲目';
}
$('export').onclick=()=>{
  const doc=document.implementation.createHTMLDocument('SKY Drive · 我的 YouTube 播放清單');
  const meta=doc.createElement('meta');meta.setAttribute('charset','utf-8');doc.head.prepend(meta);
  const style=doc.createElement('style');style.textContent='body{max-width:720px;margin:6% auto;padding:15px;font:17px/1.9 system-ui;color:#173c3e}a{color:#086655}li{margin:14px 0}';
  const list=doc.createElement('ol');
  for(const id of music.saved){
    const song=tracks.get(id);if(!song)continue;
    const li=doc.createElement('li');li.append(trackLink(song),doc.createTextNode(' · '+song.channel));list.append(li);
  }
  doc.body.append(part('h1','','SKY Drive · 我的 YouTube 播放清單'),list);
  const link=document.createElement('a');link.href=URL.createObjectURL(new Blob(['<!doctype html>'+doc.documentElement.outerHTML.replace('</head>',style.outerHTML+'</head>')],{type:'text/html;charset=utf-8'}));
  link.download='SKY-Drive-playlist.html';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),4000);
};
document.querySelectorAll('[data-cue]').forEach(b=>b.onclick=()=>useText(b.dataset.cue));
fetch('catalog.json?v=2').then(r=>r.json()).then(items=>{
  for(const t of items)if(/^[A-Za-z0-9_-]{11}$/.test(t.id))tracks.set(t.id,t);
  render();
}).catch(()=>{$('group').textContent='曲目暫時無法載入'});
