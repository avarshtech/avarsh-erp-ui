import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, App, Button, Card, Form, Popconfirm, Select, Skeleton, Space, Tabs } from 'antd';
import { useNavigate } from 'react-router-dom';
import PageHeader from '../../../components/PageHeader';
import WoDocSettingsForm from './WoDocSettingsForm';
import { buyerIdsOf, fromFormValues, toFormValues } from './woDocSettingsModel';
import {
  deleteWoDocBuyerSettings, getWoDocRules, getWoDocSettings, saveWoDocBuyerSettings, saveWoDocCompanySettings,
} from '../../../services/po/production/workOrderDocService';
import { getBuyers } from '../../../services/master/buyerService';
import { toastUnlessHandled } from '../../../utils/apiError';
import { isSuperuser } from '../../../utils/permissions';
import { WO_DOCS_LIST_PATH } from '../../../utils/workOrderDocConstants';

/** S8: the company's Work Order document settings and each buyer's overrides. Changing them is a superuser's. */
const WoDocSettingsPage = () => {
  const { message } = App.useApp();
  const navigate = useNavigate();
  const [companyForm] = Form.useForm();
  const [buyerForm] = Form.useForm();
  const [all, setAll] = useState(null);
  const [rules, setRules] = useState([]);
  const [buyers, setBuyers] = useState([]);
  const [buyerId, setBuyerId] = useState(null);
  const [saving, setSaving] = useState(false);
  const editable = isSuperuser();

  const load = useCallback(async () => {
    try {
      const [settings, ruleList, buyerList] = await Promise.all([getWoDocSettings(), getWoDocRules(), getBuyers()]);
      setAll(settings || {});
      setRules(ruleList || []);
      setBuyers(buyerList || []);
    } catch (e) {
      toastUnlessHandled(message, e, 'Could not load the settings');
    }
  }, [message]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!all || !buyerId) return;
    buyerForm.resetFields();
    buyerForm.setFieldsValue(toFormValues(all[`BUYER:${buyerId}`] || {}));
  }, [all, buyerId, buyerForm]);

  const overridden = useMemo(() => new Set(buyerIdsOf(all || {})), [all]);
  const buyerOptions = useMemo(() => buyers.map((b) => ({
    value: b.id, label: overridden.has(b.id) ? `${b.name || b.buyerName} (overridden)` : (b.name || b.buyerName),
  })), [buyers, overridden]);

  const save = async (buyer) => {
    const form = buyer ? buyerForm : companyForm;
    const values = fromFormValues(form.getFieldsValue(true), { buyer });
    setSaving(true);
    try {
      if (buyer) await saveWoDocBuyerSettings(buyerId, values);
      else await saveWoDocCompanySettings(values);
      message.success(buyer ? 'Buyer settings saved' : 'Company settings saved');
      await load();
    } catch (e) {
      toastUnlessHandled(message, e, 'Could not save the settings');
    } finally {
      setSaving(false);
    }
  };

  const removeBuyer = async () => {
    try {
      await deleteWoDocBuyerSettings(buyerId);
      message.success('Buyer overrides removed: the company settings apply');
      await load();
    } catch (e) {
      toastUnlessHandled(message, e, 'Could not remove the overrides');
    }
  };

  if (!all) return <Card><Skeleton active paragraph={{ rows: 10 }} /></Card>;

  const items = [
    { key: 'company', label: 'Company', forceRender: true,
      children: (
        <>
          <WoDocSettingsForm form={companyForm} initialValues={toFormValues(all.DEFAULT)} rules={rules} disabled={!editable} />
          {editable && <Button type="primary" loading={saving} style={{ marginTop: 16 }} onClick={() => save(false)}>Save company settings</Button>}
        </>
      ) },
    { key: 'buyer', label: 'Buyer overrides', forceRender: true,
      children: (
        <>
          <Space style={{ marginBottom: 16 }} wrap>
            <Select name="buyer" aria-label="Buyer" showSearch optionFilterProp="label" style={{ width: 320 }}
              placeholder="Choose a buyer" options={buyerOptions} value={buyerId} onChange={setBuyerId} />
            {editable && buyerId && overridden.has(buyerId) && (
              <Popconfirm title="Remove this buyer's overrides?" onConfirm={removeBuyer}>
                <Button danger>Remove overrides</Button>
              </Popconfirm>
            )}
          </Space>
          {buyerId && (
            <>
              <WoDocSettingsForm form={buyerForm} rules={rules} company={all.DEFAULT} buyer disabled={!editable} />
              {editable && <Button type="primary" loading={saving} style={{ marginTop: 16 }} onClick={() => save(true)}>Save buyer overrides</Button>}
            </>
          )}
        </>
      ) },
  ];

  return (
    <div className="animate-fade-in-up">
      <PageHeader title="Work Order document settings" onBack={() => navigate(WO_DOCS_LIST_PATH)} />
      <Card>
        {!editable && <Alert type="info" showIcon style={{ marginBottom: 16 }} title="Only a superuser can change these settings." />}
        <Tabs items={items} />
      </Card>
    </div>
  );
};

export default WoDocSettingsPage;
