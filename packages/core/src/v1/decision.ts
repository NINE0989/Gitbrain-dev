export type Decision = Readonly<{
  id: string
  documentId: string
  revision: number
  scope: string
  value: string
  reason: string
  status: 'active' | 'withdrawn'
}>

// A dependency is a direct link explicitly accepted by the author.
export type Dependency = Readonly<{
  id: string
  documentId: string
  decisionId: string
  blockId: string
  checked: Readonly<{ decisionRevision: number; blockRevision: number }>
}>

export type ReviewItem = Readonly<{
  linkId: string
  decisionRevision: number
  blockRevision: number
  status: 'pending' | 'deferred' | 'retained' | 'rewritten'
}>
