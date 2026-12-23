package androidx.media3.effect;

import androidx.media3.common.GlObjectsProvider;
import androidx.media3.common.GlTextureInfo;
import androidx.media3.common.util.GlUtil;
import java.lang.reflect.Proxy;
import java.util.ArrayList;
import java.util.List;

public class FrameDroppingLanesTest {
  private static final GlTextureInfo FRAME = new GlTextureInfo(900, -1, -1, 1080, 1920);
  private static final List<Exception> errors = new ArrayList<>();

  public static void main(String[] args) throws Exception {
    GlObjectsProvider objects =
        (GlObjectsProvider)
            Proxy.newProxyInstance(
                FrameDroppingLanesTest.class.getClassLoader(),
                new Class<?>[] {GlObjectsProvider.class},
                (proxy, method, values) -> {
                  if (!method.getName().equals("createBuffersForTexture"))
                    throw new UnsupportedOperationException(method.getName());
                  int texture = (int) values[0];
                  return new GlTextureInfo(
                      texture, GlUtil.createFboForTexture(texture), -1, (int) values[1], (int) values[2]);
                });
    DefaultFrameDroppingShaderProgram endingLane = lane();
    DefaultFrameDroppingShaderProgram startingLane = lane();

    endingLane.queueInputFrame(objects, FRAME, 0);
    endingLane.queueInputFrame(objects, FRAME, 16_000);
    endingLane.signalEndOfCurrentInputStream();
    startingLane.queueInputFrame(objects, FRAME, 0);
    endingLane.release();
    startingLane.queueInputFrame(objects, FRAME, 16_000);

    if (!errors.isEmpty())
      throw new AssertionError(
          "A lane that ended deleted the framebuffer of the one that started", errors.get(0));
    System.out.println("A lane that ends leaves the framebuffers of the other lane alone");
  }

  private static DefaultFrameDroppingShaderProgram lane() throws Exception {
    DefaultFrameDroppingShaderProgram program =
        new DefaultFrameDroppingShaderProgram(null, false, 30f);
    program.setErrorListener(Runnable::run, errors::add);
    return program;
  }
}
