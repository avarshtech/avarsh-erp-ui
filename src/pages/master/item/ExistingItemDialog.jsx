import { Alert, Button, Flex, Modal, Tag, Typography } from 'antd';
import { existingItemChoices, variantSummary } from './existingItemChoice';

const { Text } = Typography;

const Choice = ({ label, hint, onClick, primary }) => (
  <Flex vertical gap={4}>
    <Button block type={primary ? 'primary' : 'default'} onClick={onClick}>{label}</Button>
    <Text type="secondary" style={{ fontSize: 12 }}>{hint}</Text>
  </Flex>
);

/**
 * A new item's Category, Subcategory and Item Type already have their one item: says which, and asks what the user
 * meant. Nothing is opened or changed until they choose; Cancel, Esc and the cross go back to the new item.
 */
const ExistingItemDialog = ({ existing, attributes, canView, canUpdate, onOpen, onAddVariant, onOtherType, onCancel }) => {
  const item = existing?.item;
  const typed = existing?.typed || [];
  const may = existingItemChoices({ item, attributes, canView, canUpdate });
  return (
    <Modal
      title="An item already exists for this combination"
      open={!!existing}
      onCancel={onCancel}
      footer={<Button onClick={onCancel}>Cancel</Button>}
      width={520}
      centered
      destroyOnHidden
    >
      <Flex vertical gap={16}>
        <div>
          <Text strong>{item?.itemCode}</Text> <Text>{item?.itemName}</Text>
          {item?.isActive === false && <Tag style={{ marginInlineStart: 8 }}>Inactive</Tag>}
          <div><Text type="secondary">{variantSummary(item)}</Text></div>
        </div>
        <Text>Each Category, Subcategory and Item Type has one item, so a second one cannot be created. What do you want to do?</Text>
        {typed.length > 0 && (may.open || may.addVariant) && (
          <Alert type="warning" showIcon
            title={`The ${typed.join(', ')} you typed for the new item will be replaced by the existing item's if you open it.`} />
        )}
        {may.addVariant && (
          <Choice primary label="Add a new variant to it" onClick={onAddVariant}
            hint="For another colour, quality or size of the same item. The item's own details stay as they are." />
        )}
        {may.open && (
          <Choice label={may.open === 'edit' ? 'Edit the existing item' : 'View the existing item'} onClick={onOpen}
            hint={may.open === 'edit' ? 'Changes are saved to the existing item.' : 'You do not have permission to change it.'} />
        )}
        <Choice label="Create a separate item under another Item Type" onClick={onOtherType}
          hint="Goes back to the new item to choose a different Item Type." />
      </Flex>
    </Modal>
  );
};

export default ExistingItemDialog;
