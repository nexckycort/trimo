package android.opengl;

import java.nio.Buffer;
import java.util.HashMap;
import java.util.Map;
import java.util.TreeSet;

public class GLES20 {
  private static final int GL_FRAMEBUFFER_BINDING = 0x8CA6;
  private static final int GL_INVALID_FRAMEBUFFER_OPERATION = 0x506;
  private static final int MAX_TEXTURE_SIZE = 4096;

  private static final TreeSet<Integer> textures = new TreeSet<>();
  private static final TreeSet<Integer> framebuffers = new TreeSet<>();
  private static final Map<Integer, Integer> attachments = new HashMap<>();
  private static int boundFramebuffer;
  private static int error;

  // Drivers hand out the lowest free name, so a deleted one comes back at once.
  private static int allocate(TreeSet<Integer> names) {
    int name = 1;
    while (!names.add(name)) name++;
    return name;
  }

  public static int glGetError() {
    int current = error;
    error = 0;
    return current;
  }

  public static void glGetIntegerv(int name, int[] values, int offset) {
    values[offset] = name == GL_FRAMEBUFFER_BINDING ? boundFramebuffer : MAX_TEXTURE_SIZE;
  }

  public static void glGenTextures(int count, int[] names, int offset) {
    names[offset] = allocate(textures);
  }

  public static void glDeleteTextures(int count, int[] names, int offset) {
    textures.remove(names[offset]);
  }

  public static void glGenFramebuffers(int count, int[] names, int offset) {
    names[offset] = allocate(framebuffers);
  }

  public static void glDeleteFramebuffers(int count, int[] names, int offset) {
    framebuffers.remove(names[offset]);
    attachments.remove(names[offset]);
    if (boundFramebuffer == names[offset]) boundFramebuffer = 0;
  }

  public static void glBindFramebuffer(int target, int name) {
    if (name != 0) framebuffers.add(name);
    boundFramebuffer = name;
  }

  public static void glFramebufferTexture2D(
      int target, int attachment, int textureTarget, int texture, int level) {
    attachments.put(boundFramebuffer, texture);
  }

  public static void glClear(int mask) {
    if (boundFramebuffer != 0 && !attachments.containsKey(boundFramebuffer))
      error = GL_INVALID_FRAMEBUFFER_OPERATION;
  }

  public static void glBindTexture(int target, int name) {}

  public static void glTexParameteri(int target, int name, int value) {}

  public static void glTexImage2D(
      int target, int level, int internalFormat, int width, int height, int border, int format, int type, Buffer pixels) {}

  public static void glViewport(int x, int y, int width, int height) {}

  public static void glClearColor(float red, float green, float blue, float alpha) {}

  public static void glClearDepthf(float depth) {}

  public static void glDrawArrays(int mode, int first, int count) {}
}
