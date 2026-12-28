package androidx.media3.transformer;

import androidx.media3.common.C;
import androidx.media3.common.Format;
import androidx.media3.common.MimeTypes;
import androidx.media3.common.audio.AudioProcessor.AudioFormat;
import androidx.media3.exoplayer.audio.AudioSink;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;

public class ShortTailAudioTest {
  private static final long OFFSET_US = 1_000_000_000_000L;
  private static final long TAIL_US = 3_980_000;
  private static final Format PCM =
      new Format.Builder()
          .setSampleMimeType(MimeTypes.AUDIO_RAW)
          .setPcmEncoding(C.ENCODING_PCM_16BIT)
          .setChannelCount(1)
          .setSampleRate(44100)
          .build();

  private final LaneTimeline timeline = new LaneTimeline();
  private final AudioGraphInputAudioSink sink;
  private AudioGraphInput input;

  public static void main(String[] args) throws Exception {
    new ShortTailAudioTest().readingAheadOfTheOutput();
    System.out.println("The end of a clip keeps its time when the next item is already being read");
    new ShortTailAudioTest().resetWhileReadingAhead();
    System.out.println("A reset while reading ahead moves the output to the item being read");
  }

  private ShortTailAudioTest() {
    sink =
        new AudioGraphInputAudioSink(
            new AudioGraphInputAudioSink.Controller() {
              @Override
              public AudioGraphInput getAudioGraphInput(EditedMediaItem item, Format format) {
                try {
                  input = new AudioGraphInput(AudioFormat.NOT_SET, item, format);
                  return input;
                } catch (Exception e) {
                  throw new IllegalStateException(e);
                }
              }

              @Override
              public void onAudioGraphInputReleased() {}

              @Override
              public long getCurrentPositionUs(boolean sourceEnded) {
                return 0;
              }

              @Override
              public boolean shouldEnd() {
                return true;
              }
            });
    sink.addStream(LaneTimeline.item(0));
    sink.setOutputStreamOffsetUs(OFFSET_US);
    sink.addStream(LaneTimeline.item(1));
  }

  private void readingAheadOfTheOutput() throws Exception {
    configureWhileReading(1);
    write(OFFSET_US + TAIL_US);
    expectStart(TAIL_US);
  }

  private void resetWhileReadingAhead() throws Exception {
    sink.skipToLastStream();
    sink.setOutputStreamOffsetUs(OFFSET_US + LaneTimeline.ITEM_US);
    configureWhileReading(1);
    write(OFFSET_US + LaneTimeline.ITEM_US);
    expectStart(LaneTimeline.ITEM_US);
  }

  private void configureWhileReading(int item) {
    sink.configure(
        new AudioSink.AudioSinkConfig.Builder(PCM)
            .setTimeline(timeline)
            .setMediaPeriodId(LaneTimeline.item(item))
            .build());
  }

  private void write(long timeUs) throws Exception {
    ByteBuffer samples = ByteBuffer.allocateDirect(2048).order(ByteOrder.nativeOrder());
    for (int tries = 0; tries < 3; tries++) {
      if (sink.handleBuffer(samples, timeUs, 1)) return;
      input.getOutput();
    }
    throw new AssertionError("The sink never took the buffer");
  }

  private void expectStart(long timeUs) {
    if (input.getStartTimeUs() != timeUs)
      throw new AssertionError("Started at " + input.getStartTimeUs() + " instead of " + timeUs);
  }
}
