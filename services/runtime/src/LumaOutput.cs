using System;
using System.IO;
using System.IO.Ports;
using System.Diagnostics;
using System.Linq;
using System.Management;
using System.Runtime.InteropServices;
using Microsoft.Win32.SafeHandles;
using System.Threading;
class LumaOutput {
 [DllImport("cfgmgr32.dll",CharSet=CharSet.Unicode)] static extern int CM_Get_Device_Interface_ListW(ref Guid guid,string id,[Out] char[] output,int size,int flags);
 [DllImport("kernel32.dll",CharSet=CharSet.Unicode,SetLastError=true)] static extern SafeFileHandle CreateFile(string path,uint access,int share,IntPtr sa,int open,uint flags,IntPtr temp);
 [DllImport("winusb.dll",SetLastError=true)] static extern bool WinUsb_Initialize(SafeFileHandle file,out IntPtr handle);
 [DllImport("winusb.dll")] static extern bool WinUsb_Free(IntPtr handle);
 [DllImport("winusb.dll",SetLastError=true)] static extern bool WinUsb_SetPipePolicy(IntPtr dev,byte ep,int option,int len,ref int ms);
 [DllImport("winusb.dll",SetLastError=true)] static extern bool WinUsb_WritePipe(IntPtr dev,byte ep,byte[] b,int len,out int sent,IntPtr ov);
 [DllImport("winusb.dll",SetLastError=true)] static extern bool WinUsb_ReadPipe(IntPtr dev,byte ep,[Out] byte[] b,int len,out int size,IntPtr ov);
 static IntPtr zero=IntPtr.Zero;
 static void Check(bool ok,string msg){if(!ok)throw new IOException(msg);}
 static void Native(bool ok){if(!ok)throw new IOException("USB "+Marshal.GetLastWin32Error());}
 static void Free(string name){Check(Process.GetProcessesByName(name).Length==0,"Close "+name);}
 static void Send(IntPtr dev,byte[] data,int len){
   int n;Native(WinUsb_WritePipe(dev,1,data,len,out n,zero));Check(n==len,"Short USB transfer");
 }
 static byte[] Header(){
   var b=new byte[64]; b[0]=18;b[1]=52;b[2]=86;b[3]=120;return b;
 }
 static void Lcd(bool probe){
   Free("TRCC");Free("USBLCD");Free("USBLCDNEW");
   Guid guid=new Guid("1D4B2365-4749-48EA-B38A-7C6FDDDD7E26");
   var paths=new char[32768];
   Check(CM_Get_Device_Interface_ListW(ref guid,null,paths,paths.Length,0)==0,"USB discovery failed");
   var matches=new string(paths).Split('\0').Where(s=>s.StartsWith(@"\\?\usb#vid_87ad&pid_70db#",StringComparison.OrdinalIgnoreCase)).ToArray();
   Check(matches.Length==1,"Expected one 87AD:70DB LCD");
   using(var h=CreateFile(matches[0],0xc0000000,0,zero,3,0x40000000,zero)){
     Native(!h.IsInvalid);IntPtr dev;Native(WinUsb_Initialize(h,out dev));
     try{
       int timeout=1000,n;
       Native(WinUsb_SetPipePolicy(dev,1,3,4,ref timeout));Native(WinUsb_SetPipePolicy(dev,129,3,4,ref timeout));
       var req=Header();req[56]=1;Send(dev,req,64);
       var b=new byte[1024];Native(WinUsb_ReadPipe(dev,129,b,b.Length,out n,zero));
       Check(n>=37&&b.Take(4).SequenceEqual(req.Take(4))&&b[24]>0,"Unexpected LCD reply");
       Console.WriteLine("LCD PM="+b[24]+" SUB="+b[36]+" length="+n);
       if(!probe)Display(dev,b[24],b[36]);
     }finally{WinUsb_Free(dev);}
   }
 }
 static void Loop(int limit,Action<byte[]> write,Action check){
   Console.WriteLine("READY");
   var watch=Stopwatch.StartNew();
   var stream=Console.OpenStandardInput();
   for(;;){
    int lo=stream.ReadByte(); if(lo<0)return;
    int mid=stream.ReadByte(),hi=stream.ReadByte();
    int len=lo|(mid<<8)|(hi<<16);
    Check(len>0&&len<=limit,"Bad length");
    var frame=new byte[len];
    for(int pos=0;pos<len;){
      int n=stream.Read(frame,pos,len-pos);if(n<=0)return;pos+=n;
    }
    if(watch.ElapsedMilliseconds>=400){check();watch.Restart();}
    write(frame);
    Console.WriteLine("OK");
   }
 }
 static void Display(IntPtr dev,int pm,int sub){
   Check(pm==64&&sub==1,"Unsupported LCD");
   Loop(1600000,j=>{
    Check(j.Length>128&&j[0]==255&&j[1]==216&&j[j.Length-2]==255&&j[j.Length-1]==217,"JPEG required");
    int i=2;
    while(i+9<j.Length&&j[i]==255&&j[i+1]!=192&&j[i+1]!=194){int size=(j[i+2]<<8)|j[i+3];Check(size>=2,"JPEG block");i+=2+size;}
    Check(i+9<j.Length&&j[i]==255&&(j[i+1]==192||j[i+1]==194)&&((j[i+5]<<8)|j[i+6])==720&&((j[i+7]<<8)|j[i+8])==1600,"Invalid LCD frame dimensions");
    var packet=new byte[j.Length+64];Header().CopyTo(packet,0);packet[4]=2;
    BitConverter.GetBytes(1600).CopyTo(packet,8);BitConverter.GetBytes(720).CopyTo(packet,12);
    packet[56]=2;BitConverter.GetBytes(j.Length).CopyTo(packet,60);j.CopyTo(packet,64);
    var chunk=new byte[16384];
    for(int at=0;at<packet.Length;at+=chunk.Length){
      int count=Math.Min(chunk.Length,packet.Length-at);
      Buffer.BlockCopy(packet,at,chunk,0,count);Send(dev,chunk,count);
    }
    if(packet.Length%512==0)Send(dev,chunk,0);
   },()=>{Free("TRCC");Free("USBLCDNEW");Free("USBLCD");});
 }
 static byte Xor(byte[] b,int offset){byte sum=0;for(int i=offset;i<b.Length-1;i++)sum^=b[i];return sum;}
 static byte[] Packet(byte[] rgb){
   Check(rgb.Length==368*3,"LED count");
   byte[] data=new byte[rgb.Length+9];
   data[0]=85;data[1]=37;data[2]=33;
   data[6]=(byte)((rgb.Length+1)>>8);data[7]=(byte)(rgb.Length+1);
   rgb.CopyTo(data,8);data[data.Length-1]=Xor(data,8);
   return data;
 }
 static byte[] Layout(){
   var data=new byte[34];data[0]=85;data[1]=37;data[2]=34;data[8]=25;
   for(int i=0;i<12;i++)data[9+i]=(byte)i;
   new byte[]{60,20,120,20,60,88}.CopyTo(data,21);
   data[33]=Xor(data,9);return data;
 }
 static void Hub(bool probe){
   Free("Jungle Leopard Display");
   var matches=new ManagementObjectSearcher(@"SELECT * FROM Win32_PnPEntity WHERE Present=True AND Service='usbser'").Get().Cast<ManagementObject>().Where(d=>((string)d["DeviceID"]).StartsWith(@"USB\VID_1A86&PID_8042\",StringComparison.OrdinalIgnoreCase)).ToArray();
   Check(matches.Length==1 && ((string[])matches[0]["HardwareID"]).Contains(@"USB\VID_1A86&PID_8042&REV_3000"),"Expected one Leopard 8042 rev 3000");
   using(var key=Microsoft.Win32.Registry.LocalMachine.OpenSubKey(@"SYSTEM\CurrentControlSet\Enum\"+matches[0]["DeviceID"]+@"\Device Parameters")){
    string com=(string)key.GetValue("PortName");
    Check(System.Text.RegularExpressions.Regex.IsMatch(com,@"^COM[1-9][0-9]{0,2}$"),"No COM port");
    using(var port=new SerialPort(com,2000000,Parity.None,8,StopBits.One)){
      port.WriteTimeout=450;port.ReadTimeout=200;
      port.Open();
      Console.WriteLine("LEOPARD "+com);
      if(probe)return;
      bool first=true;
      Loop(1104,rgb=>{
        var packet=Packet(rgb);
        if(first){
          Free("Jungle Leopard Display");
          var layout=Layout();port.Write(layout,0,layout.Length);Thread.Sleep(120);first=false;
        }
        port.Write(packet,0,packet.Length);
        if(port.BytesToRead>0){
         var response=new byte[Math.Min(128,port.BytesToRead)];
         int read=port.Read(response,0,response.Length);
         Console.WriteLine("RX "+read+" "+BitConverter.ToString(response,0,Math.Min(8,read)));
        }
      },()=>Free("Jungle Leopard Display"));
    }
   }
 }
 static int Main(string[] args){
   try{
    if(args.Length!=1)return 2;
    switch(args[0]){
     case "hub":Hub(false);break;
     case "probe":Hub(true);break;
     case "identify":Lcd(true);break;
     case "screen":Lcd(false);break;
     default:return 2;
    }
    return 0;
   }catch(Exception e){Console.Error.WriteLine(e.Message);return 1;}
 }
}
