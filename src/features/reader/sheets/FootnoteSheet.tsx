import { ArrowLeft } from 'lucide-react'
import { Sheet } from '../../../components/ui/Sheet'
import { IconButton } from '../../../components/ui/IconButton'
import { BlockView } from '../render/BlockView'
import type { Footnote, LinkTarget } from '../../../fb2/ir'
import type { TypographySettings } from '../../../db/schema'

export interface FootnoteSheetProps {
  footnote: Footnote | null
  onClose: () => void
  typography: TypographySettings
  resourceUrls: Record<string, string>
  onLink: (target: LinkTarget) => void
}

export function FootnoteSheet({
  footnote,
  onClose,
  typography,
  resourceUrls,
  onLink,
}: FootnoteSheetProps) {
  return (
    <Sheet
      open={footnote !== null}
      onClose={onClose}
      title={footnote?.title ?? 'Footnote'}
    >
      {footnote && (
        <div
          className="reader-content pb-2 text-[0.95em]"
          style={{
            fontFamily: typography.fontFamily,
            fontSize: `${typography.fontSize}px`,
            lineHeight: typography.lineHeight,
            letterSpacing: `${typography.letterSpacing}em`,
            ['--r-ps' as string]: `${typography.paragraphSpacing}em`,
          }}
        >
          <BlockView
            blocks={footnote.blocks}
            resourceUrls={resourceUrls}
            onLink={onLink}
            onFootnote={() => {}}
          />
          <div className="mt-3 flex justify-end">
            <IconButton label="Back to reading" onClick={onClose}>
              <ArrowLeft className="h-4.5 w-4.5" />
            </IconButton>
          </div>
        </div>
      )}
    </Sheet>
  )
}