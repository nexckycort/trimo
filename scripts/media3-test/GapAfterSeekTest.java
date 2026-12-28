package androidx.media3.transformer;

import android.graphics.Bitmap;
import androidx.media3.common.C;
import androidx.media3.common.Format;
import androidx.media3.decoder.DecoderInputBuffer;
import androidx.media3.exoplayer.FormatHolder;
import androidx.media3.exoplayer.RendererCapabilities;
import androidx.media3.exoplayer.RendererConfiguration;
import androidx.media3.exoplayer.image.ImageDecoder;
import androidx.media3.exoplayer.image.ImageOutputBuffer;
import androidx.media3.exoplayer.image.ImageRenderer;
import androidx.media3.exoplayer.source.SampleStream;
import androidx.media3.exoplayer.video.VideoSink;
import java.lang.reflect.Constructor;
import java.lang.reflect.InvocationHandler;
import java.lang.reflect.Proxy;

public class GapAfterSeekTest {
  private static final long OFFSET_US = 1_000_000_000_000L;
  private static final long GAP_START_US = OFFSET_US + LaneTimeline.ITEM_US;

  private final ImageRenderer renderer;
  private boolean sampleRead;
  private boolean imageDecoded;
  private int images;

  public static void main(String[] args) throws Exception {
    GapAfterSeekTest ahead = new GapAfterSeekTest();
    ahead.render(GAP_START_US);
    ahead.expectImages(0);
    System.out.println("A gap enabled ahead of its stream waits for playback to reach it");
    GapAfterSeekTest seek = new GapAfterSeekTest();
    seek.renderer.resetPosition(GAP_START_US + 1_000, true);
    seek.render(GAP_START_US + 1_000);
    seek.expectImages(1);
    System.out.println("A gap outputs its image after a seek without waiting for playback");
  }

  private GapAfterSeekTest() throws Exception {
    Constructor<?> constructor =
        Class.forName(SequenceRenderersFactory.class.getName() + "$SequenceImageRenderer")
            .getDeclaredConstructor(ImageDecoder.Factory.class, VideoSink.class);
    constructor.setAccessible(true);
    renderer = (ImageRenderer) constructor.newInstance(decoders(), sink());
    renderer.init(0, null, null);
    renderer.setTimeline(new LaneTimeline());
    renderer.enable(
        RendererConfiguration.DEFAULT,
        new Format[] {new Format.Builder().build()},
        stream(),
        GAP_START_US,
        true,
        false,
        GAP_START_US,
        GAP_START_US,
        LaneTimeline.item(1));
  }

  private void render(long positionUs) throws Exception {
    for (int pass = 0; pass < 3; pass++) renderer.render(positionUs, 0);
  }

  private void expectImages(int expected) {
    if (images != expected)
      throw new AssertionError(images + " images reached the video graph instead of " + expected);
  }

  private VideoSink sink() {
    return fake(
        VideoSink.class,
        (proxy, method, args) -> {
          if (method.getName().equals("handleInputBitmap")) {
            images++;
            return true;
          }
          if (method.getReturnType() == boolean.class) return method.getName().equals("isInitialized");
          return null;
        });
  }

  private ImageDecoder.Factory decoders() {
    ImageDecoder decoder =
        fake(
            ImageDecoder.class,
            (proxy, method, args) -> {
              if (method.getName().equals("dequeueInputBuffer"))
                return new DecoderInputBuffer(DecoderInputBuffer.BUFFER_REPLACEMENT_MODE_NORMAL);
              if (method.getName().equals("queueInputBuffer")) imageDecoded = true;
              if (!method.getName().equals("dequeueOutputBuffer") || !imageDecoded) return null;
              imageDecoded = false;
              ImageOutputBuffer output =
                  new ImageOutputBuffer() {
                    @Override
                    public void release() {}
                  };
              output.bitmap = new Bitmap();
              return output;
            });
    return fake(
        ImageDecoder.Factory.class,
        (proxy, method, args) ->
            method.getName().equals("createImageDecoder")
                ? decoder
                : (Object) RendererCapabilities.create(C.FORMAT_HANDLED));
  }

  private SampleStream stream() {
    return fake(
        SampleStream.class,
        (proxy, method, args) -> {
          if (!method.getName().equals("readData")) return null;
          if (((int) args[2] & SampleStream.FLAG_REQUIRE_FORMAT) != 0) {
            ((FormatHolder) args[0]).format = new Format.Builder().build();
            return C.RESULT_FORMAT_READ;
          }
          if (sampleRead) return C.RESULT_NOTHING_READ;
          sampleRead = true;
          DecoderInputBuffer buffer = (DecoderInputBuffer) args[1];
          buffer.ensureSpaceForWrite(1);
          buffer.data.put((byte) 0);
          return C.RESULT_BUFFER_READ;
        });
  }

  private static <T> T fake(Class<T> type, InvocationHandler handler) {
    return type.cast(
        Proxy.newProxyInstance(type.getClassLoader(), new Class<?>[] {type}, handler));
  }
}
