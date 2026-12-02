// what anyone logged in can see about a user
export class PublicProfileDto
{
  id!: number;

  firstName!: string;

  lastName!: string;

  fullName!: string;

  gender!: string;

  age!: number | null;

  bio!: string | null;

  avatarUrl!: string | null;

  linkedin!: string | null;

  instagram!: string | null;

  facebook!: string | null;
}
