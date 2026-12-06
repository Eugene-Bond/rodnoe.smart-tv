import type Hls from "hls.js";

type NativeAudioTrack = { label: string; language: string; enabled: boolean };
type AudioTrackList = ArrayLike<NativeAudioTrack> & EventTarget;
export type TrackChoice = { id: number; label: string };
export type MediaTracks = {
  audio: TrackChoice[];
  captions: TrackChoice[];
  audioId: number;
  captionId: number;
};

export const emptyTracks: MediaTracks = {
  audio: [],
  captions: [],
  audioId: -1,
  captionId: -1,
};

export function nativeAudioTracks(video: HTMLVideoElement) {
  return (video as HTMLVideoElement & { audioTracks?: AudioTrackList })
    .audioTracks;
}

export function readTracks(video: HTMLVideoElement, hls?: Hls): MediaTracks {
  if (hls) {
    return {
      audio: hls.audioTracks.map((track, id) => ({
        id,
        label: track.name || track.lang || String(id + 1),
      })),
      captions: hls.subtitleTracks.map((track, id) => ({
        id,
        label: track.name || track.lang || String(id + 1),
      })),
      audioId: hls.audioTrack,
      captionId: hls.subtitleTrack,
    };
  }
  const audio = Array.from(nativeAudioTracks(video) ?? []);
  const captions = Array.from(video.textTracks).flatMap((track, id) =>
    track.kind === "captions" || track.kind === "subtitles"
      ? [{ track, id }]
      : [],
  );
  return {
    audio: audio.map((track, id) => ({
      id,
      label: track.label || track.language || String(id + 1),
    })),
    captions: captions.map(({ track, id }) => ({
      id,
      label: track.label || track.language || String(id + 1),
    })),
    audioId: audio.findIndex((track) => track.enabled),
    captionId: captions.find(({ track }) => track.mode === "showing")?.id ?? -1,
  };
}

export function chooseTrack(
  video: HTMLVideoElement,
  kind: "audio" | "captions",
  id: number,
  hls?: Hls,
) {
  if (hls) {
    if (kind === "audio") hls.audioTrack = id;
    else {
      hls.subtitleTrack = id;
      hls.subtitleDisplay = id >= 0;
    }
  } else if (kind === "audio") {
    Array.from(nativeAudioTracks(video) ?? []).forEach((track, index) => {
      track.enabled = index === id;
    });
  } else {
    Array.from(video.textTracks).forEach((track, index) => {
      if (track.kind === "subtitles" || track.kind === "captions")
        track.mode = index === id ? "showing" : "disabled";
    });
  }
}
