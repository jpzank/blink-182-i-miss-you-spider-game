// Official YouTube player with a dismissible panel. No redistributed recording.
export class ClipMusic {
 constructor(){this.player=null;this.ready=false;this.wanted=false;this.running=false;this.error=false;this.time=0;this.lead=0;this.entered=false;this.phase='intro';this.status=document.querySelector('#music-status');this.button=document.querySelector('#sound');this.panel=document.querySelector('#music-panel');this.videoToggle=document.querySelector('#video-toggle');this.videoVisible=true;
  this.videoToggle.onclick=()=>this.setPanelVisible(!this.videoVisible);document.querySelector('#video-close').onclick=()=>{this.setPanelVisible(false);this.videoToggle.focus();};
  window.onYouTubeIframeAPIReady=()=>{this.player=new YT.Player('clip-player',{width:356,height:200,videoId:'s1tAYmMjLdY',playerVars:{playsinline:1,rel:0,hl:'en',origin:location.origin},events:{onReady:()=>{this.ready=true;this.message('Video ready. Music starts when you enter.');if(this.wanted&&this.phase==='playing')this.play();},onStateChange:e=>{this.running=e.data===1;this.button.setAttribute('aria-pressed',String(this.running));this.button.querySelector('span').textContent=this.running?'Pause music':'Play I Miss You';this.button.setAttribute('aria-label',this.running?'Pause music':'Play I Miss You');if(this.running){this.error=false;this.message('I Miss You · blink-182');}this.report();if(e.data===0&&this.wanted&&this.phase==='playing'){this.player.seekTo(0,true);this.player.playVideo();}},onAutoplayBlocked:()=>this.message('Press ▶ in the video to start the music.'),onError:e=>{this.error=true;this.running=false;this.message('YouTube is unavailable here. Open the original video ↗');document.querySelector('#music-link').hidden=false;}}});};
  const script=document.createElement('script');script.src='https://www.youtube.com/iframe_api';script.onerror=()=>{this.failed=true;this.message('YouTube could not load. Open the video ↗');document.querySelector('#music-link').hidden=false;};document.head.append(script);
 }
 setPanelVisible(visible){this.videoVisible=visible;this.panel.hidden=!visible;const label=visible?'Hide video':'Show video';this.videoToggle.setAttribute('aria-expanded',String(visible));this.videoToggle.setAttribute('aria-label',label);this.videoToggle.setAttribute('title',label);this.videoToggle.querySelector('span').textContent=label;this.report();}
 // The band is on the stage, so the song fades as the spider walks away from it.
 setPresence(level){const volume=Math.round(28+52*Math.max(0,Math.min(1,level)));if(!this.ready||!this.running||Math.abs(volume-this.volume)<2)return;this.volume=volume;this.player.setVolume(volume);}
 message(text){this.status.textContent=text;}
 play(){this.wanted=true;if(this.ready){this.player.unMute();this.volume=75;this.player.setVolume(75);this.player.playVideo();this.message('Starting I Miss You…');}else this.message(this.failed?'YouTube could not load. Open the video ↗':'Loading the video…');}
 // The first night starts the song; later ones respect a player who paused it.
 start(){if(!this.entered)this.wanted=this.entered=true;this.time=this.lead=0;if(this.ready)this.player.seekTo(0,true);if(this.wanted)this.play();}
 toggle(){if(this.running){this.wanted=false;this.player.pauseVideo();this.message('Music paused');}else this.play();}
 setPhase(phase){this.phase=phase;if(phase==='paused'||phase==='intro'||phase==='won'){if(this.ready)this.player.pauseVideo();}else if(phase==='playing'&&this.wanted)this.play();}
 // The night follows the video while it plays and keeps its own time when it does not,
 // so a paused song never leaves the bird sitting on the windowsill.
 clock(fallback){if(this.ready&&this.running){const t=this.player.getCurrentTime();if(Number.isFinite(t)){this.time=t;this.lead=t-fallback;}}return Math.max(0,fallback+this.lead);}
 report(){document.querySelector('#music-state').textContent=JSON.stringify({ready:this.ready,playing:this.running,time:+this.time.toFixed(1),error:this.error,videoVisible:this.videoVisible});}
}
