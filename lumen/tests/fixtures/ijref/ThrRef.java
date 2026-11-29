import ij.process.AutoThresholder;
import java.io.*; import java.util.*;
public class ThrRef { public static void main(String[] a) throws Exception {
  BufferedReader r=new BufferedReader(new FileReader(a[0])); PrintWriter w=new PrintWriter(a[1]); AutoThresholder t=new AutoThresholder(); String line; String[] ms=AutoThresholder.getMethods();
  while((line=r.readLine())!=null){ String[] p=line.trim().split(" "); int[] h=new int[p.length]; for(int i=0;i<p.length;i++) h[i]=Integer.parseInt(p[i]); StringBuilder sb=new StringBuilder();
    for(String m:ms){ int v; try{ v=t.getThreshold(m,h);}catch(Exception e){v=-999;} sb.append(m).append('=').append(v).append(' ');} w.println(sb.toString().trim()); }
  w.close(); } }
