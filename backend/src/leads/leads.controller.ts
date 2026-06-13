import { Controller, Get, Post, Body, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { LeadsService } from './leads.service';
import { CreateContactLeadDto } from './dto/create-contact-lead.dto';
import { CreateFranchiseLeadDto } from './dto/create-franchise-lead.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '../roles/roles.enum';

@ApiTags('Leads — Site Institucional')
@Controller('leads')
export class LeadsController {
  constructor(private readonly leadsService: LeadsService) {}

  @Post('contact')
  @ApiOperation({ summary: 'Lead de contato do site institucional (público)' })
  async createContact(@Body() dto: CreateContactLeadDto) {
    const lead = await this.leadsService.createContact(dto);
    return {
      success: true,
      message: 'Solicitação recebida. Entraremos em contato em breve.',
      id: lead.id,
    };
  }

  @Post('franchise')
  @ApiOperation({ summary: 'Lead de franquia do site institucional (público)' })
  async createFranchise(@Body() dto: CreateFranchiseLeadDto) {
    const lead = await this.leadsService.createFranchise(dto);
    return {
      success: true,
      message: 'Candidatura recebida. Nossa equipe analisará seu perfil.',
      id: lead.id,
    };
  }

  @Get()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.MASTER_ADMIN)
  @ApiBearerAuth('JWT')
  @ApiOperation({ summary: 'Listar todos os leads capturados (MASTER_ADMIN)' })
  async findAll() {
    return { success: true, data: await this.leadsService.findAll() };
  }
}
