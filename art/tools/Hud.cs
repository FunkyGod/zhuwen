using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.IO;
public static class Hud {
 static Random rng=new Random(882);
 static Color ink=Color.FromArgb(27,25,22),red=Color.FromArgb(166,43,31),gold=Color.FromArgb(176,138,74);
 static void BrushRing(Graphics g,int x,int y,int r,Color color,int weight){
  for(int i=0;i<100;i++){
   double a=rng.NextDouble()*6.283185;
   int radius=r+rng.Next(-weight,weight)/2;
   using(Pen p=new Pen(Color.FromArgb(rng.Next(58,160),color),rng.Next(1,weight/2+1))){
    g.DrawArc(p,x-radius,y-radius,radius*2,radius*2,(float)(a*57.2958),rng.Next(23,130));
   }
  }
 }
 static void Paper(Graphics g,int w,int h){
  using(Bitmap b=new Bitmap(w,h)){
   for(int y=0;y<h;y++) for(int x=0;x<w;x++){
    double edge=Math.Min(Math.Min(x,w-x),Math.Min(y,h-y));
    double n=rng.Next(-10,11)+5*Math.Sin(y*.002+x*.007)-36*Math.Exp(-edge/21);
    if(edge>rng.Next(0,5)+2*Math.Sin(.05*x+.039*y))b.SetPixel(x,y,Color.FromArgb((int)(231+n),(int)(217+n),(int)(188+n)));
   }
   g.DrawImageUnscaled(b,0,0);
  }
  using(Pen p=new Pen(Color.FromArgb(32,117,76,42),1))
   for(int i=0;i<w*h/80;i++){
    int x=rng.Next(w),y=rng.Next(h);
    g.DrawLine(p,x,y,x+rng.Next(-9,10),y+rng.Next(-5,6));
   }
 }
 public static void Render(string dir){
  Directory.CreateDirectory(dir);
  foreach(string id in new[]{"hud_stats","timer_ring","choice_button","share_card_base"}){
   bool btn=id=="choice_button";
   using(Bitmap b=new Bitmap(btn?1080:1242,btn?1920:2688))
   using(Graphics g=Graphics.FromImage(b))
   using(Pen line=new Pen(ink,6))
   using(Pen gilt=new Pen(gold,3))
   using(SolidBrush verm=new SolidBrush(red)){
    g.SmoothingMode=SmoothingMode.AntiAlias;
    if(id=="hud_stats"){
     for(int i=0;i<4;i++){
      g.ResetTransform();g.TranslateTransform(58+289*i,80);
      BrushRing(g,40,40,39,i%2==0?gold:red,4);
      if(i==0){
       g.DrawLine(line,21,60,58,18);g.DrawLine(line,20,36,42,53);g.DrawLine(line,37,44,58,18);
      }else if(i==1){
       g.DrawLines(line,new Point[]{new Point(12,35),new Point(40,18),new Point(68,35)});
       g.DrawRectangle(line,23,36,34,23);g.DrawLine(line,39,45,39,59);
      }else if(i==2){
       g.DrawRectangle(line,19,42,42,14);g.DrawEllipse(line,30,19,20,21);
      }else{
       g.DrawBezier(line,12,40,26,18,54,18,68,40);g.DrawBezier(line,12,40,26,62,54,62,68,40);g.FillEllipse(verm,30,30,20,20);
      }
      g.DrawLine(gilt,93,40,264,40);
      for(int j=0;j<=16;j++){int h=j%4==0?13:7;g.DrawLine(j%4==0?line:gilt,98+j*10,40-h,98+j*10,40+h);}
     }
    }else if(id=="timer_ring"){
     BrushRing(g,1065,230,117,red,9);g.DrawEllipse(gilt,937,102,256,256);
     for(int i=0;i<24;i++){g.ResetTransform();g.TranslateTransform(1065,230);g.RotateTransform(i*15);g.DrawLine(gilt,0,100,0,i%6==0?83:94);}
    }else if(btn){
     g.TranslateTransform(78,874); Paper(g,924,172);
     g.DrawRectangle(gilt,17,15,890,141);
     g.FillEllipse(verm,55,64,42,42);BrushRing(g,76,85,20,red,6);
    }else{
     Paper(g,1242,2688);
     g.DrawRectangle(gilt,58,58,1126,2572);g.DrawRectangle(gilt,67,67,1108,2554);
     BrushRing(g,621,1335,258,gold,8);
     g.DrawRectangle(gilt,142,1940,958,522);
     using(Pen stamp=new Pen(red,9))g.DrawRectangle(stamp,951,162,119,119);
     for(int i=0;i<15;i++){
      int x=i%2==0?6:1236,y=rng.Next(100,2550);
      using(Pen p=new Pen(Color.FromArgb(100,ink),1))
      for(int j=0;j<14;j++){int nx=x+(i%2==0?1:-1)*rng.Next(1,9),ny=y+rng.Next(-8,14);g.DrawLine(p,x,y,nx,ny);x=nx;y=ny;}
     }
    }
    b.Save(Path.Combine(dir,"UI-ui_"+id+".png"),ImageFormat.Png);
   }
  }
 }
}