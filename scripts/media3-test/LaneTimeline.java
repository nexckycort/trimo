package androidx.media3.transformer;

import androidx.media3.common.C;
import androidx.media3.common.MediaItem;
import androidx.media3.common.Timeline;
import androidx.media3.exoplayer.source.MediaSource.MediaPeriodId;
import com.google.common.collect.ImmutableSet;

class LaneTimeline extends Timeline {
  static final long ITEM_US = 4_000_000;
  static final int ITEMS = 2;

  final EditedMediaItemSequence sequence =
      new EditedMediaItemSequence.Builder(ImmutableSet.of(C.TRACK_TYPE_AUDIO, C.TRACK_TYPE_VIDEO))
          .addGap(ITEM_US)
          .addGap(ITEM_US)
          .build();

  static MediaPeriodId item(int index) {
    return new MediaPeriodId(index);
  }

  @Override
  public int getWindowCount() {
    return 1;
  }

  @Override
  public Window getWindow(int index, Window window, long defaultPositionProjectionUs) {
    return window.set(
        0,
        MediaItem.EMPTY,
        null,
        C.TIME_UNSET,
        C.TIME_UNSET,
        C.TIME_UNSET,
        true,
        false,
        null,
        0,
        ITEMS * ITEM_US,
        0,
        ITEMS - 1,
        0);
  }

  @Override
  public int getPeriodCount() {
    return ITEMS;
  }

  @Override
  public Period getPeriod(int index, Period period, boolean setIds) {
    return period.set(sequence, index, 0, ITEM_US, index * ITEM_US);
  }

  @Override
  public int getIndexOfPeriod(Object uid) {
    return (int) uid;
  }

  @Override
  public Object getUidOfPeriod(int index) {
    return index;
  }
}
