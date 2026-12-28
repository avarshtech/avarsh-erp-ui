import { useMemo } from 'react';
import { Select } from 'antd';
import { joinMultiValue, splitMultiValue } from './attributeOptions';

/**
 * An item variant's value of a Dropdown or Multi-Select attribute, picked from the attribute's options (U295). The
 * variant keeps one string either way, as it does for every attribute: a Multi-Select's picks joined with ", ".
 */
const AttributeOptionSelect = ({ id, multiple = false, options, value, onChange, placeholder }) => {
  const choices = useMemo(() => options.map((option) => ({ label: option, value: option })), [options]);
  const picked = multiple ? splitMultiValue(value, options) : value || undefined;
  return (
    <Select
      id={id}
      mode={multiple ? 'multiple' : undefined}
      value={picked}
      options={choices}
      onChange={(next) => onChange(multiple ? joinMultiValue(next, options) : next ?? '')}
      placeholder={placeholder}
      allowClear
      showSearch
      optionFilterProp="label"
    />
  );
};

export default AttributeOptionSelect;
