"""Create the offline mono bank. Supply the CC0 recordings listed in 音效来源.md."""
import sys
from pathlib import Path
import numpy as np
from scipy import signal
import soundfile as sf
out=Path(__file__).resolve().parent
sr=24000
rng=np.random.default_rng(95)
def time(sec):return np.arange(round(sr*sec))/sr
def filt(x,band):return signal.sosfilt(signal.butter(3,band,fs=sr,btype='bandpass',output='sos'),x)
def norm(x):return x/np.max(abs(x))
def save(name,y):
 t=np.arange(len(y))/sr
 y=norm(y)*np.minimum(1,(t[-1]-t)*100)*np.minimum(1,t*5000)
 sf.write(out/(name+'.wav'),y*.94,sr,subtype='PCM_16')
def read(p):
 x,s=sf.read(p,always_2d=True)
 return filt(signal.resample_poly(x.mean(1),sr,s),[106,9900])
def sample(x,at):
 # Search for leading pressure wave close to peak, leave 1ms of lead-in.
 a=round(sr*(at-.024));v=x[a:a+round(.04*sr)]
 a+=max(0,np.argmax(abs(v)>.16*max(abs(v)))-24)
 return norm(x[a:a+4320])
def pitch(t,hz):return np.sin((2*np.pi/sr)*np.cumsum(hz+0*t))
def noise(t,lo,hi):return norm(filt(rng.normal(size=len(t)),[lo,hi]))
x=read(sys.argv[1]);b=read(sys.argv[2])
t=time(.18)
for i,at in enumerate([.184,2.449,21.443,41.265,61.189,35.099]):
 hit=sample(x,at)
 # Preserve the court reflection at ~105 ms while gating between transients.
 hit*=.075+.925*np.exp(-np.maximum(0,t-.029)*56)+.47*np.exp(-((t-.107)/.012)**2)
 hit+=.14*pitch(t,188+7*i+105*np.exp(-t*132))*np.exp(-t*62)*np.minimum(1,t*620)
 save('hit'+str(i),np.tanh(1.55*hit))
for i,at in enumerate([.135,.649,1.213]):
 y=sample(b,at)
 save('bounce'+str(i),np.tanh(1.5*y)*np.exp(-np.maximum(0,t-.036)*36))
save('body',(.86*pitch(t,89+175*np.exp(-t*70))+.2*noise(t,108,620))*np.exp(-t*33))
save('shoe',noise(t,1600,5900)*np.exp(-t*25)+.19*pitch(t,950+150*np.sin(t*68))*np.sin(np.pi*t/.18)**3*np.exp(-t*14))
t=time(.30)
save('air',(noise(t,230,820)+.48*noise(t,1500,5300))*np.sin(np.pi*t/.3)**2*np.exp(-t*9))
save('ember',(noise(t,76,460)+.4*noise(t,740,2900)+.3*pitch(t,72+84*np.exp(-t*17)))*np.exp(-t*12))
save('arc',noise(t,1800,7800)*np.exp(-t*16)*(.35+.65*(np.sin(t*231)>.1))+.17*pitch(t,850+6000*np.exp(-t*72))*np.exp(-t*42))
save('mist',noise(t,360,2400)*np.sin(np.pi*t/.3)**2*(.46+.54*np.cos(48*t)))
t=time(.48)
save('glass',sum(pitch(t,f)*np.exp(-d*t)*g for f,d,g in [(1280,13,.65),(1920,16,.54),(2609,18,.34),(3670,23,.17)])*np.minimum(1,t*300))
save('key',sum(pitch(t,f)*np.exp(-d*t)*g for f,d,g in [(523.25,11,1),(1046.5,14,.44),(1571,25,.25),(2120,41,.12)])*np.minimum(1,t*350))
t=time(.98)
cloud=noise(t,300,3600)+.46*noise(t,440,900)
for n in range(124):
 dt=t-rng.uniform(.03,.85)
 cloud+=np.where(dt>0,np.exp(-np.maximum(dt,0)*95),0)*noise(t,760,4500)*1.3
save('stands',cloud*np.sin(t*np.pi/.98)**.65)

