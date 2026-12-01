package com.workset.mobile;

import android.Manifest;
import android.content.Context;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.os.Build;
import android.os.SystemClock;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

@CapacitorPlugin(name="WorksetSteps", permissions={
    @Permission(alias="activity", strings={Manifest.permission.ACTIVITY_RECOGNITION})
})
public class WorksetStepsPlugin extends Plugin implements SensorEventListener {
    private SensorManager manager;
    private Sensor counter;
    private String key="";
    private int total=0;
    private long lastRaw=-1;
    private long startedNs=0;
    private boolean active=false;
    @Override public void load(){
        manager=(SensorManager)getContext().getSystemService(Context.SENSOR_SERVICE);
        if(manager!=null)counter=manager.getDefaultSensor(Sensor.TYPE_STEP_COUNTER);
    }
    private boolean allowed(){
        return Build.VERSION.SDK_INT<29||getPermissionState("activity")==PermissionState.GRANTED;
    }
    private JSObject accessResult(){
        JSObject o=new JSObject();
        o.put("status",counter==null?"unavailable":allowed()?"granted":"permission");
        return o;
    }
    @PluginMethod public void access(PluginCall call){call.resolve(accessResult());}
    @PluginMethod public void requestAccess(PluginCall call){
        if(counter==null||allowed()){call.resolve(accessResult());return;}
        requestPermissionForAlias("activity",call,"activityResult");
    }
    @PermissionCallback private void activityResult(PluginCall call){call.resolve(accessResult());}
    private JSObject result(String requested){
        JSObject o=new JSObject();
        o.put("key",key.equals(requested)?key:"");
        o.put("steps",key.equals(requested)?total:0);
        o.put("ready",active&&lastRaw>=0);
        return o;
    }
    private void stopListening(){
        if(manager!=null)manager.unregisterListener(this);
        active=false;lastRaw=-1;
    }
    @PluginMethod public void start(PluginCall call){
        getActivity().runOnUiThread(()->{
            String requested=call.getString("key","");
            int initial=Math.max(0,call.getInt("initialSteps",0));
            if(requested.isEmpty()||counter==null||!allowed()){call.reject("Step counter unavailable");return;}
            if(active&&key.equals(requested)){call.resolve(result(requested));return;}
            stopListening();
            key=requested;total=initial;startedNs=SystemClock.elapsedRealtimeNanos();
            try{active=manager.registerListener(this,counter,SensorManager.SENSOR_DELAY_NORMAL,0);}
            catch(SecurityException e){active=false;}
            if(!active){call.reject("Cannot start Android step counter");return;}
            call.resolve(result(requested));
        });
    }
    @PluginMethod public void snapshot(PluginCall call){
        getActivity().runOnUiThread(()->call.resolve(result(call.getString("key",""))));
    }
    @PluginMethod public void stop(PluginCall call){
        getActivity().runOnUiThread(()->{
            String requested=call.getString("key","");
            JSObject o=result(requested);
            if(key.equals(requested))stopListening();
            call.resolve(o);
        });
    }
    @Override public void onSensorChanged(SensorEvent event){
        if(!active||event.sensor.getType()!=Sensor.TYPE_STEP_COUNTER||event.timestamp<startedNs||event.values.length==0)return;
        float raw=event.values[0];
        if(!Float.isFinite(raw)||raw<0)return;
        long current=(long)raw;
        if(lastRaw>=0&&current>=lastRaw){
            long delta=current-lastRaw;
            total=(int)Math.min(Integer.MAX_VALUE,(long)total+delta);
        }
        lastRaw=current;
        notifyListeners("stepCount",result(key));
    }
    @Override public void onAccuracyChanged(Sensor sensor,int accuracy){}
    @Override protected void handleOnDestroy(){stopListening();super.handleOnDestroy();}
}
