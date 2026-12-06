local claims = std.extVar('claims');

{
  identity: {
    traits: {
      [if claims.email_verified then 'email']: claims.email,
      name: claims.preferred_username,
      username: claims.preferred_username,
    },
  },
}
