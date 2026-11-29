"use client"

import * as React from "react"
import {
  DownloadIcon,
  ExternalLinkIcon,
  XIcon,
  ZoomInIcon,
  ZoomOutIcon,
} from "lucide-react"

import { Button } from "@workspace/ui/components/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@workspace/ui/components/dialog"
import { cn } from "@workspace/ui/lib/utils"

export function ImagePreviewDialog({
  src,
  alt = "Image preview",
  filename,
  children,
}: {
  src: string
  alt?: string
  filename?: string
  children: React.ReactNode
}) {
  const [isZoomed, setIsZoomed] = React.useState(false)

  return (
    <Dialog onOpenChangeComplete={(open) => !open && setIsZoomed(false)}>
      <DialogTrigger
        nativeButton={false}
        render={
          <div
            role="button"
            tabIndex={0}
            className="group/preview relative inline-flex cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          />
        }
      >
        {children}
      </DialogTrigger>
      <DialogContent
        showCloseButton={false}
        className="fixed top-1/2 left-1/2 z-50 flex h-dvh w-screen max-w-none -translate-x-1/2 -translate-y-1/2 flex-col gap-0 rounded-none border-0 bg-black/95 p-0 text-white duration-100 sm:max-w-none"
      >
        {/* Top Action Header */}
        <DialogHeader className="flex shrink-0 flex-row items-center justify-between border-b border-white/10 bg-black/50 px-4 py-3 backdrop-blur-sm md:px-6">
          <div className="flex flex-col gap-0.5">
            <DialogTitle className="max-w-md truncate text-sm font-medium text-white/90">
              {filename || alt}
            </DialogTitle>
            <DialogDescription className="sr-only">
              Full screen image preview for {filename || alt}
            </DialogDescription>
          </div>
          <div className="flex items-center gap-1.5">
            <Button
              variant="ghost"
              size="icon-sm"
              className="size-8 rounded-md text-white/70 hover:bg-white/10 hover:text-white"
              onClick={() => setIsZoomed((prev) => !prev)}
              title={isZoomed ? "Fit to screen" : "Zoom in"}
              aria-label={isZoomed ? "Fit to screen" : "Zoom in"}
            >
              {isZoomed ? <ZoomOutIcon /> : <ZoomInIcon />}
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              className="size-8 rounded-md text-white/70 hover:bg-white/10 hover:text-white"
              render={<a href={src} download={filename || "image"} />}
              nativeButton={false}
              title="Download image"
              aria-label="Download image"
            >
              <DownloadIcon />
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              className="size-8 rounded-md text-white/70 hover:bg-white/10 hover:text-white"
              render={
                <a href={src} target="_blank" rel="noopener noreferrer" />
              }
              nativeButton={false}
              title="Open full size in new tab"
              aria-label="Open full size in new tab"
            >
              <ExternalLinkIcon />
            </Button>
            <div className="mx-1 h-4 w-px bg-white/20" />
            <DialogClose
              render={
                <Button
                  variant="ghost"
                  size="icon-sm"
                  className="size-8 rounded-md text-white/70 hover:bg-white/10 hover:text-white"
                  aria-label="Close image preview"
                >
                  <XIcon />
                </Button>
              }
            />
          </div>
        </DialogHeader>

        {/* Full-screen Image Display Area */}
        <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-auto p-4 select-none md:p-8">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={src}
            alt={alt}
            onClick={() => setIsZoomed((prev) => !prev)}
            className={cn(
              "rounded-lg object-contain shadow-2xl transition-all duration-150",
              isZoomed
                ? "max-h-none max-w-none cursor-zoom-out"
                : "max-h-full max-w-full cursor-zoom-in"
            )}
          />
        </div>

        {/* Footer Controls & Details */}
        <div className="flex shrink-0 items-center justify-between border-t border-white/10 bg-black/40 px-4 py-2 text-xs text-white/60 backdrop-blur-sm md:px-6">
          <span>
            Click image to {isZoomed ? "fit to screen" : "zoom"} • Esc to close
          </span>
          {filename && (
            <span className="max-w-xs truncate font-mono text-[11px] text-white/50">
              {filename}
            </span>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
