'use strict';
const $=id=>document.getElementById(id);
const host='music-recommendation.ele260036.projects.jetstream-cloud.org';
let context,stream,node,source,output,speaking=false,pausedUntil=0,volume=0;
let speech=[],pre=[],heard=false,quiet=0,loud=0,noise=.002;
let pending=null,busy=false,connected=false,dropAudio=false,sock,frameUrl;
let run=0,timer,deadline,watchdog,started=false,ticket=0,subtitles=true;
function status(msg,help='',retry=false){
 $('entrance').hidden=false;$('message').textContent=msg;$('hint').textContent=help;
 $('retry').hidden=!retry;
}
function caption(msg='',duration=3000){
 clearTimeout(timer);
 $('caption').textContent=msg;$('caption').hidden=!msg||!subtitles;
 timer=setTimeout(()=>$('caption').hidden=true,duration);
}
function state(s){$('live').classList.toggle('active',heard||speaking);$('live').classList.toggle('work',busy);if(s.includes('已停止朗讀'))caption('咧聽你講…',1200)}
function sayStatus(){state('')}
function silence(){
 ticket++;if(output){output.onended=null;try{output.stop()}catch{}output=null}
 speaking=false;pausedUntil=performance.now()+250;
}
async function play(b64){
 silence();const i=ticket;
 try{
  const sound=await context.decodeAudioData(Uint8Array.from(atob(b64),x=>x.charCodeAt(0)).buffer);
  if(i!==ticket||heard||busy)return;
  output=context.createBufferSource();output.buffer=sound;output.connect(context.destination);
  output.onended=()=>{if(i===ticket){speaking=false;output=null;pausedUntil=performance.now()+220;sayStatus()}};
  output.start();speaking=true;sayStatus();
 }catch{sayStatus()}
}
function resetInput(){speech=[];pre=[];heard=false;quiet=0;loud=0;volume=0}
function release(){
 ++run;clearTimeout(deadline);clearTimeout(watchdog);started=false;
 silence();resetInput();dropAudio=false;busy=false;connected=false;pending=null;
 node?.disconnect();source?.disconnect();node=null;source=null;
 stream?.getTracks().forEach(t=>t.stop());stream=null;
 context?.close().catch(()=>{});context=null;
 if(sock){sock.onclose=null;sock.onmessage=null;sock.close();sock=null}
 $('live').hidden=true;$('screen').hidden=true;$('screen').removeAttribute('src');
 if(frameUrl)URL.revokeObjectURL(frameUrl);frameUrl=null;caption();
}
function finish(msg='這次的桌面已關閉。',help='再次開啟這個網址就可以重新開始。'){
 release();status(msg,help,true);
}
function receive(ev){
 if(ev.data instanceof Blob){
   const prior=frameUrl;frameUrl=URL.createObjectURL(ev.data);
   $('screen').src=frameUrl;if(prior)URL.revokeObjectURL(prior);
   if(!connected){
    clearTimeout(deadline);connected=true;$('screen').hidden=false;$('entrance').hidden=true;
    $('live').hidden=false;pausedUntil=0;resetInput();
    caption('可以講台語矣。試講「拍開計算機」',4000);
   }return;
 }
 const m=JSON.parse(ev.data);
 if(m.type==='ended'){finish(m.message);return}
 if(m.type==='heard'||m.type==='step'){if(!heard&&!dropAudio)caption(m.text,4000);return}
 if(m.type==='reply'||m.type==='error'){
   clearTimeout(watchdog);busy=false;
   if(m.kind==='stop'){finish();return}
   if(m.captions!==undefined)subtitles=m.captions;
   if(pending){const p=pending;pending=null;send(p);return}
   if(heard||dropAudio){dropAudio=false;sayStatus();return}
   caption(m.text||m.message,Math.min(12000,2400+130*(m.text?.length||0)));
   if(m.audio)play(m.audio);sayStatus()
 }
}
function send(packet){
 if(!connected||sock?.readyState!==WebSocket.OPEN)return;
 if(busy){pending=packet;resetInput();return}
 dropAudio=false;silence();busy=true;resetInput();sayStatus();sock.send(packet);
 clearTimeout(watchdog);watchdog=setTimeout(()=>finish('主機暫時沒有回應。'),65000);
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
 if(started||document.hidden)return;
 started=true;const id=++run;
 $('retry').hidden=true;noise=.002;subtitles=true;
 try{
  const mic=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true,channelCount:1},video:false});
  if(id!==run||document.hidden){mic.getTracks().forEach(t=>t.stop());return}
  stream=mic;stream.getAudioTracks()[0].onended=()=>{if(id===run)finish('麥克風已中斷。')};
  status('正在開啟你的獨立桌面…','桌面出現後可直接講台語。說「結束」停止。');
  context=new AudioContext();const ctx=context;
  ctx.resume().catch(()=>{});
  await ctx.audioWorklet.addModule('capture.js');
  if(id!==run)return;
  if(ctx.state!=='running'){
    await new Promise(resolve=>setTimeout(resolve,550));if(id!==run)return;
    if(ctx.state!=='running'){
     status('瀏覽器尚未開啟語音。','請使用作業系統語音控制啟動「開始」。',true);
     await new Promise(resolve=>{ctx.onstatechange=()=>{if(ctx.state==='running'||ctx.state==='closed')resolve()}});
     if(id!==run)return;
     status('正在開啟你的獨立桌面…','說「結束」停止。')
    }
  }
  source=ctx.createMediaStreamSource(mic);
  node=new AudioWorkletNode(ctx,'sky-input',{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[1]});
  node.port.onmessage=e=>{if(id===run)vad(e.data)};
  source.connect(node);node.connect(ctx.destination);
  sock=new WebSocket('wss://'+host+'/v1/live');
  sock.onmessage=receive;
  sock.onclose=()=>{if(id===run)finish('連線已結束，麥克風已關閉。')};
  deadline=setTimeout(()=>{if(id===run&&!connected)finish('桌面暫時無法啟動。')},30000);
 }catch(e){
   if(id===run)finish('尚未取得麥克風。','請確認瀏覽器已獲准使用麥克風，並檢查音訊設備。')
 }
}
$('retry').onclick=()=>{if(context)context.resume().catch(()=>{});else start()};
let resume=false;
document.addEventListener('visibilitychange',()=>{
 if(document.hidden&&started){resume=true;release();status('麥克風已關閉。')}
 else if(!document.hidden&&resume){resume=false;start()}
});
window.addEventListener('pagehide',()=>{resume=false;release()});
window.addEventListener('pageshow',()=>{if(!started){if(document.hidden)resume=true;else start()}});
