import { describe, expect, it } from 'vitest';
import { mapMemberProfiles } from '../data/supabaseMappers';

const kari = {
  id: 'kari',
  auth_user_id: 'kari-user',
  name: 'Kari',
  email: 'kari@example.test',
  short_bio: 'Weekend walks',
};

describe('member profiles', () => {
  it('maps profile details with no date or phone format conversion', () => {
    const profile = mapMemberProfiles([
      { ...kari, birthday: '2000-02-29', phone_number: '+52 (123) 456-7890 ext. 5' },
    ]).kari;

    expect(profile).toMatchObject({
      shortBio: 'Weekend walks',
      birthday: '2000-02-29',
      phoneNumber: '+52 (123) 456-7890 ext. 5',
    });
  });

  it('treats optional details from older member rows as unset', () => {
    const profile = mapMemberProfiles([kari]).kari;

    expect(profile.birthday).toBeUndefined();
    expect(profile.phoneNumber).toBeUndefined();
  });
});
