package com.heatwave.tennis.preview;
import java.io.*;
import java.net.*;
import java.util.*;
import java.util.concurrent.*;
import java.security.SecureRandom;

// Each match uses one LAN-only TCP connection. Poll reads only an in-memory queue.
final class TennisLink {
    private static final int PORT=28787;
    private volatile Session current;
    static final class Session {
        volatile Socket peer;
        volatile ServerSocket listener;
        final BlockingQueue<String> out=new ArrayBlockingQueue<>(4);
        final BlockingQueue<String> in=new ArrayBlockingQueue<>(16);
        volatile boolean ended;
        void close(){
            ended=true;
            try{if(listener!=null)listener.close();}catch(IOException ignored){}
            try{if(peer!=null)peer.close();}catch(IOException ignored){}
        }
        void event(String msg){
            if(!in.offer(msg)){in.poll();in.offer(msg);}
        }
    }
    static Inet4Address local() throws Exception {
        Inet4Address other=null;
        for(NetworkInterface n:Collections.list(NetworkInterface.getNetworkInterfaces())){
            if(!n.isUp()||n.isLoopback())continue;
            for(InetAddress a:Collections.list(n.getInetAddresses())){
                if(!(a instanceof Inet4Address)||!a.isSiteLocalAddress())continue;
                if(n.getName().startsWith("wlan")||n.getName().startsWith("ap"))return (Inet4Address)a;
                if(!n.isPointToPoint())other=(Inet4Address)a;
            }
        }
        if(other==null)throw new IOException("WiFi");
        return other;
    }
    static InetAddress target(String value)throws IOException{
        if(!value.matches("[0-9]{1,3}(\\.[0-9]{1,3}){3}"))throw new IOException();
        byte[] a=new byte[4];int i=0;
        for(String part:value.split("\\.")){
            int n=Integer.parseInt(part);if(n>255)throw new IOException();a[i++]=(byte)n;
        }
        InetAddress ip=InetAddress.getByAddress(a);
        if(!ip.isSiteLocalAddress())throw new IOException();
        return ip;
    }
    synchronized void stop(){Session s=current;current=null;if(s!=null)s.close();}
    void send(String msg){
        Session s=current;
        if(s==null||s.ended||msg.length()>19000)return;
        if(!s.out.offer(msg)){s.out.poll();s.out.offer(msg);}
    }
    String poll(){
        Session s=current;
        if(s==null)return "";
        String msg=s.in.poll();return msg==null?"":msg;
    }
    synchronized void start(String invite,int hero){
        stop();
        if(hero<0||hero>5)return;
        Session s=current=new Session();
        new Thread(()->run(s,invite,hero),"tennis-link").start();
    }
    private void run(Session s,String invite,int hero){
        boolean host=invite.isEmpty(),linked=false;
        try{
            String pin;
            if(host){
                InetAddress ip=local();
                ServerSocket ss=s.listener=new ServerSocket();
                ss.setReuseAddress(true);ss.bind(new InetSocketAddress(ip,PORT),2);
                pin=String.valueOf(100000+new SecureRandom().nextInt(900000));
                s.event("ROOM "+ip.getHostAddress()+":"+pin);
                for(int tries=0;tries<12&&!s.ended;tries++){
                    Socket p=s.peer=ss.accept();p.setSoTimeout(4000);
                    try{
                        String hello=new DataInputStream(p.getInputStream()).readUTF();
                        if(p.getInetAddress().isSiteLocalAddress()&&hello.matches("T97 "+pin+" [0-5]")){
                            new DataOutputStream(p.getOutputStream()).writeUTF("T97 "+hero);
                            s.event("PLAY "+hello.charAt(hello.length()-1));linked=true;break;
                        }
                    }catch(IOException ignored){}
                    p.close();
                }
                ss.close();
                if(!linked)return;
            }else{
                String[] parts=invite.split(":");
                if(parts.length!=2||!parts[1].matches("[0-9]{6}"))throw new IOException();
                Socket p=s.peer=new Socket();
                p.connect(new InetSocketAddress(target(parts[0]),PORT),5500);p.setSoTimeout(5000);
                new DataOutputStream(p.getOutputStream()).writeUTF("T97 "+parts[1]+" "+hero);
                String hello=new DataInputStream(p.getInputStream()).readUTF();
                if(!hello.matches("T97 [0-5]"))throw new IOException();
                s.event("PLAY "+hello.charAt(4));linked=true;
            }
            if(s.ended)return;
            Socket p=s.peer;p.setTcpNoDelay(true);p.setSoTimeout(9000);
            DataOutputStream out=new DataOutputStream(p.getOutputStream());
            DataInputStream in=new DataInputStream(p.getInputStream());
            new Thread(()->{
                try{while(!s.ended){
                    String msg=s.out.poll(2,TimeUnit.SECONDS);
                    out.writeUTF(msg==null?"PING":msg);
                }}catch(Exception e){s.close();}
            },"tennis-send").start();
            while(!s.ended){
                String msg=in.readUTF();
                if(msg.equals("PING"))continue;
                if(msg.equals("AGAIN")||(host?msg.startsWith("MOVE "):msg.startsWith("STATE ")))s.event(msg);
            }
        }catch(Exception ignored){}finally{
            s.close();s.event(linked?"LEFT":host?"NO_WIFI":"FAILED");
        }
    }
}

