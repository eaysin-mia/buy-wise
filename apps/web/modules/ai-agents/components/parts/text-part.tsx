"use client"

import ReactMarkdown from "react-markdown"
import rehypeRaw from "rehype-raw"
import rehypeSanitize from "rehype-sanitize"
import remarkGfm from "remark-gfm"

import { ImagePreviewDialog } from "@/modules/ai-agents/components/image-preview-dialog"
import { MarkdownPre } from "@/modules/ai-agents/components/markdown-code"
import { type TextMessagePart } from "@/modules/ai-agents/dtos/thread.dto"

export function TextPart({ part }: { part: TextMessagePart }) {
  return (
    <div className="typeset typeset-docs">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[rehypeRaw, rehypeSanitize]}
        components={{
          pre: MarkdownPre,
          table: ({ children, ...props }) => (
            <div
              tabIndex={0}
              role="region"
              aria-label="Table"
              className="not-typeset my-4 w-full overflow-x-auto rounded-lg border border-border bg-card/40 shadow-xs"
            >
              <table
                className="w-full border-collapse text-left text-sm"
                {...props}
              >
                {children}
              </table>
            </div>
          ),
          thead: ({ children, ...props }) => (
            <thead
              className="border-b border-border bg-muted/60 text-xs font-semibold tracking-wider text-muted-foreground uppercase"
              {...props}
            >
              {children}
            </thead>
          ),
          tbody: ({ children, ...props }) => (
            <tbody className="divide-y divide-border/60 text-sm" {...props}>
              {children}
            </tbody>
          ),
          tr: ({ children, ...props }) => (
            <tr
              className="transition-colors even:bg-muted/15 hover:bg-muted/40"
              {...props}
            >
              {children}
            </tr>
          ),
          th: ({ children, ...props }) => (
            <th
              className="px-4 py-3 text-left align-middle font-semibold whitespace-nowrap text-foreground [[align=center]]:text-center [[align=right]]:text-right"
              {...props}
            >
              {children}
            </th>
          ),
          td: ({ children, ...props }) => (
            <td
              className="px-4 py-3 text-left align-top leading-relaxed text-foreground [&_br]:mb-1.5 [[align=center]]:text-center [[align=right]]:text-right"
              {...props}
            >
              {children}
            </td>
          ),
          hr: ({ ...props }) => (
            <hr className="my-6 border-border" {...props} />
          ),
          a: ({ children, href, ...props }) => (
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-primary underline underline-offset-4 transition-colors hover:text-primary/80"
              {...props}
            >
              {children}
            </a>
          ),
          code: ({ children, className, ...props }) => {
            const isBlock = Boolean(className && /language-/.test(className))
            if (!isBlock) {
              return (
                <code
                  className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs font-medium text-foreground"
                  {...props}
                >
                  {children}
                </code>
              )
            }
            return (
              <code className={className} {...props}>
                {children}
              </code>
            )
          },
          img: ({ src, alt }) => {
            const imageSrc = typeof src === "string" ? src : undefined
            if (!imageSrc) return null
            return (
              <ImagePreviewDialog src={imageSrc} alt={alt || "Image"}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={imageSrc}
                  alt={alt || "Image"}
                  className="my-2 max-h-96 cursor-pointer rounded-lg object-contain transition-opacity hover:opacity-95"
                />
              </ImagePreviewDialog>
            )
          },
        }}
      >
        {part.text}
      </ReactMarkdown>
    </div>
  )
}
