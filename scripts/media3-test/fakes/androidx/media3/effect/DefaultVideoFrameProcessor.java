package androidx.media3.effect;

import android.content.Context;
import android.graphics.Bitmap;
import android.view.Surface;
import androidx.media3.common.ColorInfo;
import androidx.media3.common.DebugViewProvider;
import androidx.media3.common.Effect;
import androidx.media3.common.Format;
import androidx.media3.common.GlObjectsProvider;
import androidx.media3.common.OnInputFrameProcessedListener;
import androidx.media3.common.SurfaceInfo;
import androidx.media3.common.VideoFrameProcessor;
import androidx.media3.common.util.TimestampIterator;
import java.util.List;
import java.util.concurrent.Executor;
import java.util.concurrent.ExecutorService;

public final class DefaultVideoFrameProcessor implements VideoFrameProcessor {
  private final ExecutorService glExecutor;
  private final Executor listenerExecutor;
  private final VideoFrameProcessor.Listener listener;
  private volatile boolean inputEnded;

  private DefaultVideoFrameProcessor(
      ExecutorService glExecutor, Executor listenerExecutor, VideoFrameProcessor.Listener listener) {
    this.glExecutor = glExecutor;
    this.listenerExecutor = listenerExecutor;
    this.listener = listener;
  }

  @Override
  public void signalEndOfInput() {
    if (inputEnded) throw new IllegalStateException("The input had already ended");
    inputEnded = true;
    glExecutor.execute(() -> listenerExecutor.execute(listener::onEnded));
  }

  @Override
  public void flush() {
    inputEnded = false;
    try {
      glExecutor.submit(() -> {}).get();
    } catch (Exception e) {
      throw new IllegalStateException(e);
    }
  }

  @Override
  public boolean queueInputBitmap(Bitmap bitmap, TimestampIterator timestamps) {
    throw new UnsupportedOperationException();
  }

  @Override
  public boolean queueInputTexture(int textureId, long presentationTimeUs) {
    throw new UnsupportedOperationException();
  }

  @Override
  public void setOnInputFrameProcessedListener(OnInputFrameProcessedListener listener) {}

  @Override
  public void setOnInputSurfaceReadyListener(Runnable listener) {}

  @Override
  public Surface getInputSurface() {
    throw new UnsupportedOperationException();
  }

  @Override
  public void redraw() {
    throw new UnsupportedOperationException();
  }

  @Override
  public void registerInputStream(
      @InputType int inputType, Format format, List<Effect> effects, long offsetToAddUs) {}

  @Override
  public boolean registerInputFrame() {
    throw new UnsupportedOperationException();
  }

  @Override
  public int getPendingInputFrameCount() {
    return 0;
  }

  @Override
  public void setOutputSurfaceInfo(SurfaceInfo info) {}

  @Override
  public void renderOutputFrame(long renderTimeNs) {}

  @Override
  public void release() {}

  public static final class Factory implements VideoFrameProcessor.Factory {
    private final ExecutorService glExecutor;

    Factory(ExecutorService glExecutor) {
      this.glExecutor = glExecutor;
    }

    @Override
    public DefaultVideoFrameProcessor create(
        Context context,
        DebugViewProvider debugViewProvider,
        ColorInfo outputColorInfo,
        boolean renderFramesAutomatically,
        Executor listenerExecutor,
        VideoFrameProcessor.Listener listener) {
      return new DefaultVideoFrameProcessor(glExecutor, listenerExecutor, listener);
    }

    public Builder buildUpon() {
      return new Builder(glExecutor);
    }

    public static final class Builder {
      private ExecutorService glExecutor;

      Builder(ExecutorService glExecutor) {
        this.glExecutor = glExecutor;
      }

      public Builder setGlObjectsProvider(GlObjectsProvider provider) {
        return this;
      }

      public Builder setExecutorService(ExecutorService executor) {
        glExecutor = executor;
        return this;
      }

      public Builder setTextureOutput(GlTextureProducer.Listener listener, int capacity) {
        return this;
      }

      public Factory build() {
        return new Factory(glExecutor);
      }
    }
  }
}
