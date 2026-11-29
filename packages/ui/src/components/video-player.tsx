"use client"

import type * as React from "react"
import {
  HlsJsVideo,
  type HlsJsVideoProps,
} from "@videojs/react/media/hlsjs-video"
import {
  Video,
  VideoPlayer as BaseVideoPlayer,
  usePlayer as useVideoPlayer,
  type VideoPlayerProps as BaseVideoPlayerProps,
  type VideoProps,
} from "@videojs/react/video"

import {
  VideoSkin,
  type VideoSkinProps,
} from "@workspace/ui/components/videojs/video/skin"
import { cn } from "cn"

export type VideoPlayerAspectRatio = "video" | "4/3" | "square" | "21/9"

const aspectRatioClasses: Record<VideoPlayerAspectRatio, string> = {
  video: "aspect-video",
  "4/3": "aspect-[4/3]",
  square: "aspect-square",
  "21/9": "aspect-[21/9]",
}

export interface VideoPlayerProps extends Omit<VideoProps, "title" | "poster"> {
  /** Accessible title for the video player. */
  title?: string
  /** Poster image URL displayed before playback starts. */
  poster?: string
  /** Available playback speed options. */
  defaultPlaybackRates?: number[]
  /** Aspect ratio of the responsive player container. Defaults to `"video"` (16:9). */
  aspectRatio?: VideoPlayerAspectRatio
  /** Force HLS.js playback (auto-detected when `src` contains `.m3u8`). */
  hls?: boolean
  /** Additional classes applied to the `VideoSkin` container. */
  containerClassName?: string
  /** Props forwarded to `VideoSkin`. */
  skinProps?: Omit<VideoSkinProps, "children">
  /** Optional `<source>` or `<track>` elements rendered inside the media element. */
  children?: React.ReactNode
}

/**
 * Responsive, accessible Video.js 10 player built from the editable
 * `@videojs/video` shadcn registry skin.
 *
 * Automatically uses `HlsJsVideo` for `.m3u8` adaptive streams (enabling
 * multi-quality selection) and `Video` for progressive MP4/WebM sources.
 */
type VideoSkinStyle = React.CSSProperties & {
  "--media-accent-color"?: string
  "--media-accent-text-color"?: string
  "--media-border-radius"?: string
  "--media-control-radius"?: string
  "--media-controls-radius"?: string
  "--media-popup-radius"?: string
  "--media-menu-item-radius"?: string
  "--media-font-family"?: string
}

export function VideoPlayer({
  src,
  poster,
  title,
  defaultPlaybackRates,
  aspectRatio = "video",
  hls,
  playsInline = true,
  preload = "metadata",
  containerClassName,
  skinProps,
  className,
  children,
  ...videoProps
}: VideoPlayerProps) {
  const hlsSrc =
    typeof src === "string" && (hls || src.includes(".m3u8")) ? src : null
  const hlsPreload: HlsJsVideoProps["preload"] =
    preload === "none" || preload === "metadata" || preload === "auto"
      ? preload
      : "metadata"

  const skinStyle: VideoSkinStyle = {
    "--media-accent-color": "var(--primary)",
    "--media-accent-text-color": "var(--primary-foreground)",
    "--media-border-radius": "var(--radius-lg)",
    "--media-control-radius": "var(--radius-md)",
    "--media-controls-radius": "var(--radius-lg)",
    "--media-popup-radius": "var(--radius-md)",
    "--media-menu-item-radius": "var(--radius-sm)",
    "--media-font-family": "var(--font-sans)",
    ...skinProps?.style,
  }

  const mediaClassName = cn("size-full object-contain", className)

  return (
    <BaseVideoPlayer
      title={title}
      poster={poster}
      defaultPlaybackRates={defaultPlaybackRates}
    >
      <VideoSkin
        {...skinProps}
        style={skinStyle}
        className={cn(
          "w-full",
          aspectRatioClasses[aspectRatio],
          containerClassName,
          skinProps?.className
        )}
      >
        {hlsSrc ? (
          <HlsJsVideo
            src={hlsSrc}
            playsInline={playsInline}
            preload={hlsPreload}
            className={mediaClassName}
            {...(videoProps as Omit<
              HlsJsVideoProps,
              "src" | "playsInline" | "preload" | "className"
            >)}
          >
            {children}
          </HlsJsVideo>
        ) : (
          <Video
            src={src}
            playsInline={playsInline}
            preload={preload}
            className={mediaClassName}
            {...videoProps}
          >
            {children}
          </Video>
        )}
      </VideoSkin>
    </BaseVideoPlayer>
  )
}

export {
  BaseVideoPlayer as VideoPlayerRoot,
  HlsJsVideo as VideoPlayerHlsMedia,
  Video as VideoPlayerMedia,
  VideoSkin as VideoPlayerSkin,
  useVideoPlayer,
}
