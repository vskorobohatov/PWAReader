import type { Block, Inline, LinkTarget } from '../../../fb2/ir'

export interface BlockViewProps {
  blocks: Block[]
  resourceUrls: Record<string, string>
  onLink: (target: LinkTarget) => void
  onFootnote: (footnoteId: string) => void
  blockOffset?: number
}

export function BlockView({
  blocks,
  resourceUrls,
  onLink,
  onFootnote,
  blockOffset = 0,
}: BlockViewProps) {
  return (
    <>
      {blocks.map((block, i) => (
        <BlockElement
          key={i}
          block={block}
          index={blockOffset + i}
          resourceUrls={resourceUrls}
          onLink={onLink}
          onFootnote={onFootnote}
        />
      ))}
    </>
  )
}

function BlockElement({
  block,
  index,
  resourceUrls,
  onLink,
  onFootnote,
}: {
  block: Block
  index: number
  resourceUrls: Record<string, string>
  onLink: (target: LinkTarget) => void
  onFootnote: (footnoteId: string) => void
}) {
  switch (block.type) {
    case 'paragraph':
      return (
        <p data-block-index={index}>
          <InlineView inlines={block.inlines} onLink={onLink} onFootnote={onFootnote} />
        </p>
      )
    case 'poem':
      return (
        <div data-block-index={index} className="my-[1em] pl-[1em] text-[0.95em]">
          {block.epigraph && block.epigraph.length > 0 && (
            <div className="mb-[0.8em] text-right italic opacity-80">
              <BlockView
                blocks={block.epigraph}
                resourceUrls={resourceUrls}
                onLink={onLink}
                onFootnote={onFootnote}
              />
            </div>
          )}
          {block.stanzas.map((stanza, si) => (
            <div key={si} className={si > 0 ? 'mt-[1em]' : undefined}>
              {stanza.subtitle && (
                <div className="italic opacity-75">{stanza.subtitle}</div>
              )}
              {stanza.lines.map((line, li) => (
                <div
                  key={li}
                  style={line.indent ? { marginLeft: `${line.indent * 2}em` } : undefined}
                >
                  <InlineView inlines={line.inlines} onLink={onLink} onFootnote={onFootnote} />
                </div>
              ))}
            </div>
          ))}
          {block.author && (
            <div className="mt-[0.6em] text-right italic opacity-75">
              <InlineView inlines={block.author} onLink={onLink} onFootnote={onFootnote} />
            </div>
          )}
        </div>
      )
    case 'epigraph':
      return (
        <div
          data-block-index={index}
          className="my-[1em] pl-[2em] text-right text-[0.92em] italic opacity-85"
        >
          <BlockView
            blocks={block.blocks}
            resourceUrls={resourceUrls}
            onLink={onLink}
            onFootnote={onFootnote}
          />
        </div>
      )
    case 'citation':
      return (
        <blockquote
          data-block-index={index}
          className="my-[1em] border-l-2 border-current/30 pl-[1em]"
        >
          <BlockView
            blocks={block.blocks}
            resourceUrls={resourceUrls}
            onLink={onLink}
            onFootnote={onFootnote}
          />
        </blockquote>
      )
    case 'subtitle':
      return (
        <p data-block-index={index} className="text-center italic opacity-80">
          {block.text}
        </p>
      )
    case 'table':
      return (
        <div data-block-index={index} className="overflow-x-auto">
          <table>
            <tbody>
              {block.rows.map((row, ri) => (
                <tr key={ri}>
                  {row.cells.map((cell, ci) => {
                    const content = (
                      <BlockView
                        blocks={cell.blocks}
                        resourceUrls={resourceUrls}
                        onLink={onLink}
                        onFootnote={onFootnote}
                      />
                    )
                    return cell.isHeader ? (
                      <th key={ci} colSpan={cell.colspan}>
                        {content}
                      </th>
                    ) : (
                      <td key={ci} colSpan={cell.colspan}>
                        {content}
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )
    case 'image': {
      const url = resourceUrls[block.resourceId]
      if (!url) return null
      return (
        <figure data-block-index={index} className="my-[1em] text-center">
          <img
            src={url}
            alt={block.alt ?? ''}
            loading="lazy"
            className="mx-auto max-h-[70vh] max-w-full rounded-lg"
          />
        </figure>
      )
    }
    case 'emptyLine':
      return <div data-block-index={index} style={{ height: '1em' }} aria-hidden />
    default:
      return null
  }
}

export function InlineView({
  inlines,
  onLink,
  onFootnote,
}: {
  inlines: Inline[]
  onLink: (target: LinkTarget) => void
  onFootnote: (footnoteId: string) => void
}) {
  return (
    <>
      {inlines.map((inline, i) => (
        <InlineElement
          key={i}
          inline={inline}
          onLink={onLink}
          onFootnote={onFootnote}
        />
      ))}
    </>
  )
}

function InlineElement({
  inline,
  onLink,
  onFootnote,
}: {
  inline: Inline
  onLink: (target: LinkTarget) => void
  onFootnote: (footnoteId: string) => void
}) {
  switch (inline.type) {
    case 'text':
      return <>{inline.value}</>
    case 'style': {
      const inner = (
        <InlineView inlines={inline.inlines} onLink={onLink} onFootnote={onFootnote} />
      )
      switch (inline.style) {
        case 'strong':
          return <strong>{inner}</strong>
        case 'emphasis':
        case 'italic':
          return <em>{inner}</em>
        case 'underline':
          return <u>{inner}</u>
        case 'strikethrough':
          return <s>{inner}</s>
        case 'code':
          return <code>{inner}</code>
        case 'sup':
          return <sup>{inner}</sup>
        case 'sub':
          return <sub>{inner}</sub>
        case 'big':
          return <span style={{ fontSize: '1.2em' }}>{inner}</span>
        case 'small':
          return <span style={{ fontSize: '0.85em' }}>{inner}</span>
      }
      return <>{inner}</>
    }
    case 'link': {
      const { target } = inline
      if (target.kind === 'external') {
        return (
          <a
            href={target.url}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
          >
            <InlineView inlines={inline.inlines} onLink={onLink} onFootnote={onFootnote} />
          </a>
        )
      }
      return (
        <a
          href="#"
          onClick={(e) => {
            e.preventDefault()
            if (target.kind === 'internal') onLink(target)
          }}
        >
          <InlineView inlines={inline.inlines} onLink={onLink} onFootnote={onFootnote} />
        </a>
      )
    }
    case 'footnoteRef':
      return (
        <sup>
          <button
            onClick={(e) => {
              e.preventDefault()
              e.stopPropagation()
              onFootnote(inline.footnoteId)
            }}
            className="cursor-pointer font-semibold text-accent underline decoration-dotted underline-offset-2"
            aria-label={`Footnote ${inline.label ?? inline.footnoteId}`}
          >
            {inline.label ?? inline.footnoteId}
          </button>
        </sup>
      )
  }
}