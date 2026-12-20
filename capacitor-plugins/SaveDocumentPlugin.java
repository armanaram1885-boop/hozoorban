package ir.hozorban.app;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.util.Base64;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.OutputStream;

@CapacitorPlugin(name = "SaveDocument")
public class SaveDocumentPlugin extends Plugin {

    @PluginMethod
    public void saveDocument(PluginCall call) {
        String filename = call.getString("filename", "hozorban-report");
        String mimeType = call.getString("mimeType", "application/octet-stream");
        String data = call.getString("data");

        if (data == null || data.isEmpty()) {
            call.reject("Missing file data");
            return;
        }

        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType(mimeType != null && !mimeType.isEmpty() ? mimeType : "*/*");
        intent.putExtra(Intent.EXTRA_TITLE, filename);

        try {
            startActivityForResult(call, intent, "onSaveDocumentResult");
        } catch (Exception e) {
            call.reject("Unable to open save picker: " + e.getMessage());
        }
    }

    @ActivityCallback
    private void onSaveDocumentResult(PluginCall call, ActivityResult result) {
        if (call == null) {
            return;
        }

        if (
            result.getResultCode() != Activity.RESULT_OK ||
            result.getData() == null ||
            result.getData().getData() == null
        ) {
            JSObject ret = new JSObject();
            ret.put("cancelled", true);
            call.resolve(ret);
            return;
        }

        Uri uri = result.getData().getData();
        String data = call.getString("data", "");
        String filename = call.getString("filename", "hozorban-report");

        try {
            byte[] bytes = Base64.decode(data, Base64.DEFAULT);
            try (OutputStream out = getContext().getContentResolver().openOutputStream(uri, "wt")) {
                if (out == null) {
                    call.reject("Unable to open output stream");
                    return;
                }
                out.write(bytes);
                out.flush();
            }

            JSObject ret = new JSObject();
            ret.put("cancelled", false);
            ret.put("uri", uri.toString());
            ret.put("filename", filename);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Failed to write file: " + e.getMessage());
        }
    }
}
