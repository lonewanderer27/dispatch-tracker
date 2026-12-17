interface Props {
  name: string | null | undefined
}

/** The bill-to name; whether it is a client or a company has its own column (BillToKind). */
export function BillToName({ name }: Props) {
  return <span>{name ?? '-'}</span>
}
