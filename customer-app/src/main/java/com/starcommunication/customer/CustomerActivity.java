package com.starcommunication.customer;

import android.app.Activity;
import android.app.DownloadManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageInfo;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.Settings;
import android.graphics.Color;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;
import androidx.core.content.FileProvider;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;

public class CustomerActivity extends Activity {
  private WebView web;
  private long pendingDownload=-1;
  private File downloadedApk;
  private static final String REMOTE_HTML = "https://raw.githubusercontent.com/rezaulfahim806-sys/STAR-COMMUNICATION95/customer-apk-bangla-blue/customer-app/src/main/assets/customer.html";
  private static final String RELEASE_API = "https://api.github.com/repos/rezaulfahim806-sys/STAR-COMMUNICATION95/releases/latest";
  private BroadcastReceiver downloadReceiver;
  @Override public void onCreate(Bundle b){
    super.onCreate(b);
    web=new WebView(this);setContentView(web);
    WebSettings s=web.getSettings();s.setJavaScriptEnabled(true);s.setDomStorageEnabled(true);s.setAllowFileAccess(false);s.setAllowContentAccess(false);
    web.addJavascriptInterface(new UpdateBridge(),"AndroidUpdater");
    web.setBackgroundColor(Color.WHITE);web.setWebViewClient(new WebViewClient(){
      private boolean handleAppReturn(String url){
        if(url==null)return false;
        if(url.startsWith("starcomm://payment-return")){
          loadFreshPage();
          return true;
        }
        if(url.startsWith("http://")||url.startsWith("https://")||url.startsWith("about:")||url.startsWith("javascript:")||url.startsWith("data:"))return false;
        try{
          if(url.startsWith("intent:")){
            Intent intent=Intent.parseUri(url,Intent.URI_INTENT_SCHEME);
            if(intent.resolveActivity(getPackageManager())!=null){startActivity(intent);return true;}
            String fallback=intent.getStringExtra("browser_fallback_url");
            if(fallback!=null&&fallback.startsWith("https://")){web.loadUrl(fallback);return true;}
            return true;
          }
          Intent external=new Intent(Intent.ACTION_VIEW,Uri.parse(url));
          if(external.resolveActivity(getPackageManager())!=null){startActivity(external);return true;}
        }catch(Exception ignored){return true;}
        return false;
      }
      @Override public boolean shouldOverrideUrlLoading(WebView view,String url){return handleAppReturn(url);}
      @Override public boolean shouldOverrideUrlLoading(WebView view,android.webkit.WebResourceRequest request){return handleAppReturn(request.getUrl().toString());}
    });
    registerDownloadReceiver();loadFreshPage();
  }
  private void registerDownloadReceiver(){
    downloadReceiver=new BroadcastReceiver(){@Override public void onReceive(Context context,Intent intent){
      if(DownloadManager.ACTION_DOWNLOAD_COMPLETE.equals(intent.getAction())){
        long id=intent.getLongExtra(DownloadManager.EXTRA_DOWNLOAD_ID,-1);
        if(id==pendingDownload){DownloadManager dm=(DownloadManager)getSystemService(DOWNLOAD_SERVICE);Uri uri=dm.getUriForDownloadedFile(id);if(uri!=null){downloadedApk=new File(getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS),"star-customer-update.apk");installDownloadedApk();}else Toast.makeText(CustomerActivity.this,"APK ডাউনলোড ব্যর্থ হয়েছে। আবার চেষ্টা করুন।",Toast.LENGTH_LONG).show();}
      }
    }};
    IntentFilter filter=new IntentFilter(DownloadManager.ACTION_DOWNLOAD_COMPLETE);
    if(Build.VERSION.SDK_INT>=33)registerReceiver(downloadReceiver,filter,Context.RECEIVER_NOT_EXPORTED);else registerReceiver(downloadReceiver,filter);
  }
  private void loadFreshPage(){new Thread(()->{String html=null;HttpURLConnection c=null;try{c=(HttpURLConnection)new URL(REMOTE_HTML).openConnection();c.setConnectTimeout(7000);c.setReadTimeout(7000);c.setUseCaches(false);c.setRequestProperty("Cache-Control","no-cache");if(c.getResponseCode()==200){try(InputStream in=c.getInputStream();ByteArrayOutputStream out=new ByteArrayOutputStream()){byte[] buf=new byte[8192];int n;while((n=in.read(buf))>0&&out.size()<2*1024*1024)out.write(buf,0,n);String x=out.toString("UTF-8");if(x.contains("STAR COMMUNICATION")&&x.contains("<html"))html=x;}}}catch(Exception ignored){}finally{if(c!=null)c.disconnect();}final String page=html;runOnUiThread(()->{if(page!=null)web.loadDataWithBaseURL("https://raw.githubusercontent.com/rezaulfahim806-sys/STAR-COMMUNICATION95/customer-apk-bangla-blue/customer-app/src/main/assets/",page,"text/html","UTF-8",null);else web.loadUrl("file:///android_asset/customer.html");});}).start();}
  private class UpdateBridge{
    @JavascriptInterface public void checkForUpdate(){new Thread(()->{HttpURLConnection c=null;try{c=(HttpURLConnection)new URL(RELEASE_API).openConnection();c.setConnectTimeout(10000);c.setReadTimeout(10000);c.setRequestProperty("Accept","application/vnd.github+json");c.setRequestProperty("User-Agent","STAR-COMMUNICATION-Customer-App");if(c.getResponseCode()!=200)throw new Exception("আপডেট সার্ভার থেকে তথ্য পাওয়া যায়নি।");ByteArrayOutputStream out=new ByteArrayOutputStream();try(InputStream in=c.getInputStream()){byte[] b=new byte[8192];int n;while((n=in.read(b))>0)out.write(b,0,n);}JSONObject release=new JSONObject(out.toString("UTF-8"));JSONArray assets=release.optJSONArray("assets");String apkUrl=null;if(assets!=null)for(int i=0;i<assets.length();i++){JSONObject a=assets.getJSONObject(i);if("customer-app-debug.apk".equals(a.optString("name"))){apkUrl=a.optString("browser_download_url");break;}}if(apkUrl==null)throw new Exception("নতুন APK পাওয়া যায়নি।");int latest=0;java.util.regex.Matcher vm=java.util.regex.Pattern.compile("versionCode\\s*=\\s*(\\d+)").matcher(release.optString("body",""));if(vm.find())latest=Integer.parseInt(vm.group(1));PackageInfo pi=getPackageManager().getPackageInfo(getPackageName(),0);int current=Build.VERSION.SDK_INT>=28?(int)pi.getLongVersionCode():pi.versionCode;final String url=apkUrl;final boolean update=latest>current;runOnUiThread(()->{if(web!=null)web.evaluateJavascript("window.onNativeUpdateCheck && window.onNativeUpdateCheck("+update+",'"+url+"')",null);});}catch(Exception e){final String msg=e.getMessage()==null?"আপডেট পরীক্ষা করা যায়নি।":e.getMessage();runOnUiThread(()->{if(web!=null)web.evaluateJavascript("window.onNativeUpdateError && window.onNativeUpdateError("+JSONObject.quote(msg)+")",null);});}finally{if(c!=null)c.disconnect();}}).start();}
    @JavascriptInterface public void downloadUpdate(String url){runOnUiThread(()->startApkDownload(url));}
  }
  private void startApkDownload(String url){try{if(url==null||!url.startsWith("https://github.com/"))throw new Exception("অবৈধ APK লিংক");DownloadManager.Request req=new DownloadManager.Request(Uri.parse(url));req.setTitle("STAR COMMUNICATION Update");req.setDescription("নতুন Customer App ডাউনলোড হচ্ছে…");req.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);req.setDestinationInExternalFilesDir(this,Environment.DIRECTORY_DOWNLOADS,"star-customer-update.apk");pendingDownload=((DownloadManager)getSystemService(DOWNLOAD_SERVICE)).enqueue(req);Toast.makeText(this,"APK ডাউনলোড শুরু হয়েছে।",Toast.LENGTH_LONG).show();}catch(Exception e){Toast.makeText(this,e.getMessage(),Toast.LENGTH_LONG).show();}}
  private void installDownloadedApk(){try{DownloadManager dm=(DownloadManager)getSystemService(DOWNLOAD_SERVICE);Uri uri=dm.getUriForDownloadedFile(pendingDownload);if(uri==null)throw new Exception("ডাউনলোড করা APK খুঁজে পাওয়া যায়নি।");if(Build.VERSION.SDK_INT>=26&&!getPackageManager().canRequestPackageInstalls()){Intent s=new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,Uri.parse("package:"+getPackageName()));startActivity(s);Toast.makeText(this,"এই অ্যাপের জন্য Install unknown apps অনুমতি দিন, তারপর ফিরে আসুন।",Toast.LENGTH_LONG).show();return;}Intent i=new Intent(Intent.ACTION_VIEW);i.setDataAndType(uri,"application/vnd.android.package-archive");i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION|Intent.FLAG_ACTIVITY_NEW_TASK);startActivity(i);pendingDownload=-1;}catch(Exception e){Toast.makeText(this,"ইনস্টল শুরু করা যায়নি: "+e.getMessage(),Toast.LENGTH_LONG).show();}}
  @Override protected void onResume(){super.onResume();if(pendingDownload!=-1){DownloadManager dm=(DownloadManager)getSystemService(DOWNLOAD_SERVICE);Uri u=dm.getUriForDownloadedFile(pendingDownload);if(u!=null&&Build.VERSION.SDK_INT>=26&&getPackageManager().canRequestPackageInstalls())installDownloadedApk();}}
  @Override protected void onDestroy(){if(downloadReceiver!=null)try{unregisterReceiver(downloadReceiver);}catch(Exception ignored){}super.onDestroy();}
  @Override public void onBackPressed(){if(web!=null&&web.canGoBack())web.goBack();else super.onBackPressed();}
}
