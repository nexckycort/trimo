package androidx.media3.common.util;

import android.content.Context;

public class GlProgram {
  public GlProgram(Context context, int vertexShader, int fragmentShader) {}

  public void use() {}

  public void delete() {}

  public void setBufferAttribute(String name, float[] values, int size) {}

  public void setSamplerTexIdUniform(String name, int texture, int unit) {}

  public void setFloatsUniform(String name, float[] values) {}

  public void bindAttributesAndUniforms() {}
}
