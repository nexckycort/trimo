package androidx.media3.effect;

import androidx.media3.common.ColorInfo;
import androidx.media3.common.DebugViewProvider;
import androidx.media3.common.VideoFrameProcessingException;
import androidx.media3.common.VideoGraph;
import java.util.ArrayList;
import java.util.List;
import java.util.Queue;
import java.util.concurrent.ConcurrentLinkedQueue;

public class LayeredGraphEndTest {
  private static final int PRIMARY = 0;
  private static final int LANE = 1;

  private final Queue<Runnable> playerThread = new ConcurrentLinkedQueue<>();
  private final List<Exception> errors = new ArrayList<>();
  private final MultipleInputVideoGraph graph;
  private int ends;

  public static void main(String[] args) throws Exception {
    Thread.setDefaultUncaughtExceptionHandler(
        (thread, error) -> {
          error.printStackTrace();
          System.exit(1);
        });
    new LayeredGraphEndTest().laneEndsAgainAfterTheComposition();
    System.out.println("A lane flushed after the composition ended can end again");
    new LayeredGraphEndTest().endFromBeforeASeek();
    System.out.println("An end from before a seek doesn't end the composition after it");
    System.exit(0);
  }

  private LayeredGraphEndTest() throws Exception {
    graph =
        new MultipleInputVideoGraph.Factory(new DefaultVideoFrameProcessor.Factory(null))
            .create(
                null,
                ColorInfo.SDR_BT709_LIMITED,
                DebugViewProvider.NONE,
                new VideoGraph.Listener() {
                  @Override
                  public void onEnded(long finalFramePresentationTimeUs) {
                    ends++;
                  }

                  @Override
                  public void onError(VideoFrameProcessingException exception) {
                    errors.add(exception);
                  }
                },
                playerThread::add,
                0,
                false);
    graph.initialize();
    graph.registerInput(PRIMARY);
    graph.registerInput(LANE);
    settle();
    errors.clear();
  }

  private void laneEndsAgainAfterTheComposition() throws Exception {
    graph.signalEndOfInput(PRIMARY);
    graph.signalEndOfInput(LANE);
    settle();
    expectEnds(1);

    graph.flush(LANE);
    graph.signalEndOfInput(LANE);
    settle();
    expectEnds(1);

    graph.flush(PRIMARY);
    graph.signalEndOfInput(PRIMARY);
    settle();
    expectEnds(2);
  }

  private void endFromBeforeASeek() throws Exception {
    graph.signalEndOfInput(PRIMARY);
    graph.signalEndOfInput(LANE);
    graph.flush(PRIMARY);
    graph.flush(LANE);
    settle();
    expectEnds(0);

    graph.signalEndOfInput(PRIMARY);
    graph.signalEndOfInput(LANE);
    settle();
    expectEnds(1);
  }

  private void settle() throws Exception {
    for (int i = 0; i < 10; i++) {
      Thread.sleep(10);
      for (Runnable task = playerThread.poll(); task != null; task = playerThread.poll()) task.run();
    }
  }

  private void expectEnds(int expected) {
    if (!errors.isEmpty()) throw new AssertionError("The graph failed", errors.get(0));
    if (ends != expected)
      throw new AssertionError("The composition ended " + ends + " times, not " + expected);
  }
}
