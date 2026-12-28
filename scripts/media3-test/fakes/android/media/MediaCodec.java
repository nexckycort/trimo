package android.media;

public class MediaCodec {
  public static class CryptoInfo {
    public void setPattern(Pattern pattern) {}

    public static class Pattern {
      public Pattern(int blocksToEncrypt, int blocksToSkip) {}

      public void set(int blocksToEncrypt, int blocksToSkip) {}
    }
  }
}
