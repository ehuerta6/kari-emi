import React from 'react';
import { useStore } from '../data/store';
import { isMovieSubject } from '../utils/subjects';
import type { EntityDetailViewProps } from './details/DetailShared';
import { GenericItemDetailView } from './details/GenericItemDetailView';
import { MenuItemDetailView } from './details/MenuItemDetailView';
import { MovieDetailView } from './details/MovieDetailView';
import { PlaceDetailView } from './details/PlaceDetailView';

export const SubjectDetailView: React.FC<EntityDetailViewProps> = (props) => {
  const { getSubjectReviewBucket } = useStore();
  const { subject } = props;

  if (subject.kind === 'place') {
    return <PlaceDetailView {...props} />;
  }
  if (isMovieSubject(subject, getSubjectReviewBucket)) {
    return <MovieDetailView {...props} />;
  }
  if (subject.kind === 'menu_item') {
    return <MenuItemDetailView {...props} />;
  }
  return <GenericItemDetailView {...props} />;
};
