import { Card } from 'antd';
import { useNavigate } from 'react-router-dom';
import PageHeader from '../../components/PageHeader';
import useAssetLookups from '../../hooks/useAssetLookups';
import AssetCategoryTab from './components/AssetCategoryTab';

/**
 * Asset Setup - the categories every asset is filed under.
 *
 * Its own permission key: a category's code becomes part of every asset ID
 * printed under it, so inventing categories is a different job from adding
 * assets. Unit, Department and Floor are not here - they are HR's masters, shared
 * on purpose so "assets on B1's 1st floor" and "people on B1's 1st floor" cannot
 * drift apart.
 *
 * It used to have a second tab for the lines on each floor. An asset is located no
 * further than its floor now, so there is nothing left to set up here but categories
 * and the tabs went with them.
 */
const AssetSetup = () => {
  const navigate = useNavigate();
  const lookups = useAssetLookups();

  return (
    <div className="animate-fade-in-up">
      <PageHeader
        title="Asset Setup"
        subtitle="The categories every asset is filed under, and their extra fields"
        onBack={() => navigate('/assets')}
      />
      <Card>
        <AssetCategoryTab lookups={lookups} />
      </Card>
    </div>
  );
};

export default AssetSetup;
