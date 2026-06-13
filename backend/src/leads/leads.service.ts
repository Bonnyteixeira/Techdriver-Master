import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Lead, LeadType } from './leads.entity';
import { CreateContactLeadDto } from './dto/create-contact-lead.dto';
import { CreateFranchiseLeadDto } from './dto/create-franchise-lead.dto';

@Injectable()
export class LeadsService {
  constructor(@InjectRepository(Lead) private repo: Repository<Lead>) {}

  createContact(dto: CreateContactLeadDto): Promise<Lead> {
    return this.repo.save(
      this.repo.create({
        type: LeadType.CONTACT,
        name: dto.name,
        email: dto.email,
        phone: dto.whatsapp,
        cep: dto.cep,
        address: dto.address,
        number: dto.number,
        neighborhood: dto.neighborhood,
        city: dto.city,
        state: dto.state,
        interest: dto.interest,
      }),
    );
  }

  createFranchise(dto: CreateFranchiseLeadDto): Promise<Lead> {
    return this.repo.save(
      this.repo.create({
        type: LeadType.FRANCHISE,
        name: dto.name,
        email: dto.email,
        phone: dto.phone,
        cep: dto.cep,
        city: dto.city,
        state: dto.state,
        capital: dto.capital,
        experience: dto.experience,
        about: dto.about,
      }),
    );
  }

  findAll(): Promise<Lead[]> {
    return this.repo.find({ order: { createdAt: 'DESC' } });
  }

  findRecent(limit = 5): Promise<Lead[]> {
    return this.repo.find({ order: { createdAt: 'DESC' }, take: limit });
  }

  countAll(): Promise<number> {
    return this.repo.count();
  }
}
