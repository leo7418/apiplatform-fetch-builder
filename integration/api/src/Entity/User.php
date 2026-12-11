<?php

namespace App\Entity;

use ApiPlatform\Doctrine\Orm\Filter\ExistsFilter;
use ApiPlatform\Doctrine\Orm\Filter\OrderFilter;
use ApiPlatform\Doctrine\Orm\Filter\RangeFilter;
use ApiPlatform\Doctrine\Orm\Filter\SearchFilter;
use ApiPlatform\Metadata\ApiFilter;
use ApiPlatform\Metadata\ApiResource;
use ApiPlatform\Metadata\GetCollection;
use ApiPlatform\Metadata\Link;
use ApiPlatform\Serializer\Filter\PropertyFilter;
use Doctrine\ORM\Mapping as ORM;

// The class is also read under its company.
#[ORM\Entity]
#[ApiResource]
#[ApiResource(
    uriTemplate: '/companies/{companyId}/users',
    uriVariables: ['companyId' => new Link(toProperty: 'company', fromClass: Company::class)],
    operations: [new GetCollection()],
)]
#[ApiFilter(SearchFilter::class, properties: ['name' => 'partial', 'company' => 'exact'])]
#[ApiFilter(OrderFilter::class, properties: ['name'])]
#[ApiFilter(ExistsFilter::class, properties: ['company'])]
#[ApiFilter(RangeFilter::class, properties: ['id'])]
#[ApiFilter(PropertyFilter::class)]
class User
{
    #[ORM\Id]
    #[ORM\GeneratedValue]
    #[ORM\Column]
    private ?int $id = null;

    #[ORM\Column]
    public string $name = '';

    #[ORM\Column]
    public string $email = '';

    #[ORM\ManyToOne(inversedBy: 'users')]
    public ?Company $company = null;

    public function getId(): ?int
    {
        return $this->id;
    }
}
