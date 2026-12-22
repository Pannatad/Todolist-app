import { Pencil, Trash2 } from 'lucide-react';
import { RowMenu } from '../../ui';

export default function ClassItemActions({ title, onEdit, onDelete, disabled }) {
  return <RowMenu label={`Actions for ${title}`} disabled={disabled} items={[
    { label: 'Edit', icon: Pencil, onSelect: onEdit },
    { label: 'Delete', icon: Trash2, destructive: true, onSelect: onDelete },
  ]} />;
}
