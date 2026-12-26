package android.util;

import java.util.ArrayList;
import java.util.TreeMap;

public class SparseArray<E> {
  private final TreeMap<Integer, E> values = new TreeMap<>();

  public SparseArray() {}

  public SparseArray(int capacity) {}

  public E get(int key) {
    return values.get(key);
  }

  public E get(int key, E fallback) {
    return values.getOrDefault(key, fallback);
  }

  public void put(int key, E value) {
    values.put(key, value);
  }

  public void remove(int key) {
    values.remove(key);
  }

  public void clear() {
    values.clear();
  }

  public int size() {
    return values.size();
  }

  public int indexOfKey(int key) {
    return new ArrayList<>(values.keySet()).indexOf(key);
  }

  public int keyAt(int index) {
    return new ArrayList<>(values.keySet()).get(index);
  }

  public E valueAt(int index) {
    return new ArrayList<>(values.values()).get(index);
  }
}
