"use client"

import * as React from "react"
import { cn } from "cn"
import {
  CircleAlertIcon,
  CircleXIcon,
  CloudUploadIcon,
  XIcon,
} from "lucide-react"

import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@workspace/ui/components/alert"
import { Button } from "@workspace/ui/components/button"
import { Card, CardContent } from "@workspace/ui/components/card"
import { FileType, getFileType } from "@workspace/ui/components/file-type"
import { Progress } from "@workspace/ui/components/progress"

export interface FileUploadItem {
  id: string
  file: File
  preview: string
  progress: number
  status: "uploading" | "completed" | "error"
  error?: string
}

export interface FileUploadDefaultItem {
  id: string
  src: string
  alt?: string
  name?: string
}

export interface FileUploadProps {
  /** Initial pre-existing items to display in the preview grid. */
  defaultItems?: FileUploadDefaultItem[]
  /** Controlled list of uploaded file items. */
  value?: FileUploadItem[]
  /** Maximum number of uploaded files allowed. */
  maxFiles?: number
  /** Maximum file size in bytes. */
  maxSize?: number
  /** Comma-separated MIME types or file extensions (e.g. `"image/*"` or `".png,.jpg"`). */
  accept?: string
  /** Allow selecting multiple files at once. Defaults to `maxFiles !== 1`. */
  multiple?: boolean
  /** Disable file selection and removal. */
  disabled?: boolean
  /** Show the per-file upload progress list below the dropzone. */
  showProgressList?: boolean
  /** Heading displayed inside the dropzone. */
  title?: React.ReactNode
  /** Helper text displayed below the dropzone heading. */
  description?: React.ReactNode
  /** Label for the file picker button. */
  buttonText?: React.ReactNode
  /** Number of columns in the preview grid. */
  columns?: 1 | 2 | 3 | 4
  className?: string
  /** Called whenever the uploaded files list changes. */
  onFilesChange?: (files: FileUploadItem[]) => void
  /** Custom async upload handler. Falls back to simulated progress when omitted. */
  onUpload?: (
    file: File,
    onProgress: (progress: number) => void
  ) => Promise<void>
  /** Called when all files in a batch finish uploading. */
  onUploadComplete?: (files: FileUploadItem[]) => void
  /** Called when a default item is removed. */
  onDefaultItemRemove?: (id: string) => void
}

const GRID_COLUMNS: Record<NonNullable<FileUploadProps["columns"]>, string> = {
  1: "grid-cols-1",
  2: "grid-cols-2",
  3: "grid-cols-3",
  4: "grid-cols-2 sm:grid-cols-4",
}

function formatBytes(bytes: number): string {
  if (bytes === 0) return "0 Bytes"
  const k = 1024
  const sizes = ["Bytes", "KB", "MB", "GB"]
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`
}

function matchesAccept(file: File, accept: string): boolean {
  const trimmed = accept.trim()
  if (!trimmed || trimmed === "*" || trimmed === "*/*") return true

  const fileName = file.name.toLowerCase()
  const fileType = file.type.toLowerCase()

  return trimmed.split(",").some((rawToken) => {
    const token = rawToken.trim().toLowerCase()
    if (!token) return false
    if (token.startsWith(".")) return fileName.endsWith(token)
    if (token.endsWith("/*")) {
      const prefix = token.slice(0, -1)
      return fileType.startsWith(prefix)
    }
    return fileType === token
  })
}

function formatAcceptHint(accept: string, maxSize: number): string {
  const trimmed = accept.trim()
  const sizeText = formatBytes(maxSize)
  if (!trimmed || trimmed === "*" || trimmed === "*/*") {
    return `Any file, up to ${sizeText}.`
  }
  if (trimmed === "image/*") {
    return `Images, up to ${sizeText}.`
  }
  return `${trimmed}, up to ${sizeText}.`
}

interface PreviewCardProps {
  src: string
  alt: string
  disabled?: boolean
  onRemove: () => void
}

function PreviewCard({ src, alt, disabled, onRemove }: PreviewCardProps) {
  return (
    <Card className="group/item relative flex shrink-0 items-center justify-center rounded-md bg-accent/50 p-0 shadow-none">
      <img
        src={src}
        className="h-30 w-full rounded-md object-cover"
        alt={alt}
      />
      {!disabled && (
        <Button
          type="button"
          onClick={onRemove}
          variant="outline"
          size="icon"
          aria-label={`Remove ${alt}`}
          className="absolute inset-e-1.5 top-1.5 size-6 rounded-full bg-background/80 opacity-0 shadow-sm group-hover/item:opacity-100 hover:bg-background focus-visible:opacity-100"
        >
          <XIcon className="size-3.5" />
        </Button>
      )}
    </Card>
  )
}

const EMPTY_DEFAULT_ITEMS: FileUploadDefaultItem[] = []

/**
 * Dynamic drag-and-drop file uploader with image previews, validation,
 * and pluggable or simulated upload progress tracking.
 */
export function FileUpload({
  defaultItems = EMPTY_DEFAULT_ITEMS,
  value,
  maxFiles = 10,
  maxSize = 2 * 1024 * 1024,
  accept = "image/*",
  multiple,
  disabled = false,
  showProgressList = true,
  title = "Choose a file or drag & drop here.",
  description,
  buttonText = "Browse File",
  columns = 4,
  className,
  onFilesChange,
  onUpload,
  onUploadComplete,
  onDefaultItemRemove,
}: FileUploadProps) {
  const [internalFiles, setInternalFiles] = React.useState<FileUploadItem[]>([])
  const [removedDefaultIds, setRemovedDefaultIds] = React.useState<Set<string>>(
    () => new Set()
  )
  const [isDragging, setIsDragging] = React.useState(false)
  const [errors, setErrors] = React.useState<string[]>([])

  const files = value ?? internalFiles
  const visibleDefaultItems = React.useMemo(
    () => defaultItems.filter((item) => !removedDefaultIds.has(item.id)),
    [defaultItems, removedDefaultIds]
  )
  const allowMultiple = multiple ?? maxFiles !== 1
  const inputRef = React.useRef<HTMLInputElement>(null)
  const timersRef = React.useRef<Map<string, ReturnType<typeof setInterval>>>(
    new Map()
  )
  const filesRef = React.useRef<FileUploadItem[]>(files)
  filesRef.current = files

  React.useEffect(() => {
    const timers = timersRef.current
    return () => {
      timers.forEach((interval) => clearInterval(interval))
      timers.clear()
      filesRef.current.forEach((item) => {
        if (item.preview) URL.revokeObjectURL(item.preview)
      })
    }
  }, [])

  const updateFiles = React.useCallback(
    (updater: (prev: FileUploadItem[]) => FileUploadItem[]) => {
      const next = updater(filesRef.current)
      filesRef.current = next
      if (value === undefined) {
        setInternalFiles(next)
      }
      onFilesChange?.(next)
      return next
    },
    [onFilesChange, value]
  )

  const runUpload = React.useCallback(
    (item: FileUploadItem) => {
      const setProgress = (progress: number) => {
        const clamped = Math.min(100, Math.max(0, progress))
        updateFiles((prev) =>
          prev.map((entry) =>
            entry.id === item.id ? { ...entry, progress: clamped } : entry
          )
        )
      }

      const markCompleted = () => {
        const next = updateFiles((prev) =>
          prev.map((entry) =>
            entry.id === item.id
              ? { ...entry, progress: 100, status: "completed" as const }
              : entry
          )
        )
        if (
          next.length > 0 &&
          next.every((entry) => entry.status === "completed")
        ) {
          onUploadComplete?.(next)
        }
      }

      if (onUpload) {
        onUpload(item.file, setProgress)
          .then(markCompleted)
          .catch((err: unknown) => {
            const message = err instanceof Error ? err.message : "Upload failed"
            updateFiles((prev) =>
              prev.map((entry) =>
                entry.id === item.id
                  ? { ...entry, status: "error" as const, error: message }
                  : entry
              )
            )
          })
        return
      }

      let progress = 0
      const interval = setInterval(() => {
        progress += Math.random() * 20
        if (progress >= 100) {
          clearInterval(interval)
          timersRef.current.delete(item.id)
          markCompleted()
        } else {
          setProgress(progress)
        }
      }, 100)
      timersRef.current.set(item.id, interval)
    },
    [onUpload, onUploadComplete, updateFiles]
  )

  const addFiles = React.useCallback(
    (incoming: FileList | File[]) => {
      if (disabled) return

      const newItems: FileUploadItem[] = []
      const newErrors: string[] = []
      const existingCount = filesRef.current.length

      Array.from(incoming).forEach((file) => {
        if (!matchesAccept(file, accept)) {
          newErrors.push(`${file.name}: Unsupported file type (${accept})`)
          return
        }
        if (file.size > maxSize) {
          newErrors.push(
            `${file.name}: File size must be less than ${formatBytes(maxSize)}`
          )
          return
        }
        if (existingCount + newItems.length >= maxFiles) {
          newErrors.push(`${file.name}: Maximum ${maxFiles} files allowed`)
          return
        }

        const isImage = file.type.startsWith("image/")
        newItems.push({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
          file,
          preview: isImage ? URL.createObjectURL(file) : "",
          progress: 0,
          status: "uploading",
        })
      })

      setErrors(newErrors)

      if (newItems.length > 0) {
        updateFiles((prev) => [...prev, ...newItems])
        newItems.forEach((item) => runUpload(item))
      }
    },
    [accept, disabled, maxFiles, maxSize, runUpload, updateFiles]
  )

  const removeDefaultItem = React.useCallback(
    (id: string) => {
      if (disabled) return
      setRemovedDefaultIds((prev) => new Set(prev).add(id))
      onDefaultItemRemove?.(id)
    },
    [disabled, onDefaultItemRemove]
  )

  const removeFile = React.useCallback(
    (id: string) => {
      if (disabled) return
      const timer = timersRef.current.get(id)
      if (timer) {
        clearInterval(timer)
        timersRef.current.delete(id)
      }
      updateFiles((prev) => {
        const target = prev.find((item) => item.id === id)
        if (target?.preview) {
          URL.revokeObjectURL(target.preview)
        }
        return prev.filter((item) => item.id !== id)
      })
    },
    [disabled, updateFiles]
  )

  const handleDragEnter = React.useCallback(
    (e: React.DragEvent) => {
      e.preventDefault()
      e.stopPropagation()
      if (!disabled) setIsDragging(true)
    },
    [disabled]
  )

  const handleDragLeave = React.useCallback((e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setIsDragging(false)
  }, [])

  const handleDragOver = React.useCallback((e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
  }, [])

  const handleDrop = React.useCallback(
    (e: React.DragEvent) => {
      e.preventDefault()
      e.stopPropagation()
      setIsDragging(false)
      if (disabled) return

      if (e.dataTransfer.files.length > 0) {
        addFiles(e.dataTransfer.files)
      }
    },
    [addFiles, disabled]
  )

  const handleInputChange = React.useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      if (e.target.files && e.target.files.length > 0) {
        addFiles(e.target.files)
      }
      e.target.value = ""
    },
    [addFiles]
  )

  const imageFiles = files.filter((item) => Boolean(item.preview))
  const gridClass = GRID_COLUMNS[columns]

  return (
    <div className={cn("w-full max-w-4xl", className)}>
      {(visibleDefaultItems.length > 0 || imageFiles.length > 0) && (
        <div className="mb-6 space-y-4">
          {visibleDefaultItems.length > 0 && (
            <div className={cn("grid gap-2.5", gridClass)}>
              {visibleDefaultItems.map((item, index) => (
                <PreviewCard
                  key={item.id}
                  src={item.src}
                  alt={item.alt ?? item.name ?? `Uploaded item ${index + 1}`}
                  disabled={disabled}
                  onRemove={() => removeDefaultItem(item.id)}
                />
              ))}
            </div>
          )}

          {imageFiles.length > 0 && (
            <div className={cn("grid gap-2.5", gridClass)}>
              {imageFiles.map((item) => (
                <PreviewCard
                  key={item.id}
                  src={item.preview}
                  alt={item.file.name}
                  disabled={disabled}
                  onRemove={() => removeFile(item.id)}
                />
              ))}
            </div>
          )}
        </div>
      )}

      <input
        ref={inputRef}
        type="file"
        accept={accept}
        multiple={allowMultiple}
        disabled={disabled}
        onChange={handleInputChange}
        className="sr-only"
      />

      <Card
        className={cn(
          "rounded-md border-dashed shadow-none transition-colors",
          disabled && "pointer-events-none opacity-60",
          isDragging
            ? "border-primary bg-primary/5"
            : "border-muted-foreground/25 hover:border-muted-foreground/50"
        )}
        onDragEnter={handleDragEnter}
        onDragLeave={handleDragLeave}
        onDragOver={handleDragOver}
        onDrop={handleDrop}
      >
        <CardContent className="text-center">
          <div className="mx-auto mb-3 flex size-8 items-center justify-center rounded-full border border-border">
            <CloudUploadIcon className="size-4" />
          </div>
          <h3 className="mb-0.5 text-sm font-semibold text-foreground">
            {title}
          </h3>
          <span className="mb-3 block text-xs font-normal text-secondary-foreground">
            {description ?? formatAcceptHint(accept, maxSize)}
          </span>
          <Button
            type="button"
            size="sm"
            disabled={disabled}
            onClick={() => inputRef.current?.click()}
          >
            {buttonText}
          </Button>
        </CardContent>
      </Card>

      {showProgressList && files.length > 0 && (
        <div className="mt-6 space-y-3">
          {files.map((item) => {
            const byName = getFileType(item.file.name)
            const fileType =
              byName !== "empty" ? byName : getFileType(item.file.type)

            return (
              <Card key={item.id} className="rounded-md p-0 shadow-none">
                <CardContent className="flex items-center gap-2 p-3">
                  <FileType type={fileType} size="sm" />
                  <div className="flex w-full min-w-0 flex-col gap-1.5">
                    <div className="-mt-1 flex w-full items-center justify-between gap-2.5">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span className="truncate text-xs leading-none font-medium text-foreground">
                          {item.file.name}
                        </span>
                        <span className="shrink-0 text-xs leading-none font-normal text-muted-foreground">
                          {formatBytes(item.file.size)}
                        </span>
                        {item.status === "uploading" && (
                          <p className="shrink-0 text-xs text-muted-foreground">
                            Uploading... {Math.round(item.progress)}%
                          </p>
                        )}
                        {item.status === "error" && (
                          <p className="shrink-0 text-xs text-destructive">
                            {item.error ?? "Upload failed"}
                          </p>
                        )}
                      </div>
                      {!disabled && (
                        <Button
                          type="button"
                          onClick={() => removeFile(item.id)}
                          variant="ghost"
                          size="icon"
                          aria-label={`Remove ${item.file.name}`}
                          className="size-6 shrink-0"
                        >
                          <CircleXIcon className="size-3.5" />
                        </Button>
                      )}
                    </div>

                    <Progress
                      value={item.progress}
                      className="h-1 transition-all duration-300"
                    />
                  </div>
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}

      {errors.length > 0 && (
        <Alert variant="destructive" className="mt-5">
          <CircleAlertIcon />
          <AlertTitle>File upload error(s)</AlertTitle>
          <AlertDescription>
            {errors.map((error, index) => (
              <p key={index} className="last:mb-0">
                {error}
              </p>
            ))}
          </AlertDescription>
        </Alert>
      )}
    </div>
  )
}
